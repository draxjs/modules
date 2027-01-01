import {Client, EqualityFilter, InvalidCredentialsError, NoSuchObjectError, InsufficientAccessError,
    InappropriateAuthError, StrongAuthRequiredError, UnwillingToPerformError, BusyError, UnavailableError} from 'ldapts';
import {type AuthLogger, BadCredentialsError, ExternalAuthFallbackError} from '@drax/identity-back';
import type {LdapConnectionConfig} from '../config/LdapConfig.js';
import LdapUnavailableError from '../errors/LdapUnavailableError.js';

interface BindCredentials {
    dn: string;
    username: string;
    password: string;
}

const networkCodes = new Set(['ECONNREFUSED', 'ECONNRESET', 'EHOSTUNREACH', 'ENETUNREACH', 'ENETDOWN',
    'ETIMEDOUT', 'ESOCKETTIMEDOUT', 'ENOTFOUND', 'EAI_AGAIN', 'EPIPE']);

function unavailable(error: unknown): boolean {
    if (error instanceof Error && accountRestricted(error.message)) return false;
    if (error instanceof BusyError || error instanceof UnavailableError) return true;
    if (!(error instanceof Error)) return false;
    const code = (error as NodeJS.ErrnoException).code;
    return code ? networkCodes.has(code) :
        /^(Connection timeout|(?:Bind|Compare|Search)Request: Operation timed out|Connection closed before message response was received|Socket error\. Message type:)/.test(error.message);
}

function accountRestricted(message: string): boolean {
    return /account (?:is |has been )?(?:locked|disabled)|data (?:533|775)\b/i.test(message);
}

// Compare the exact RDN without reading profile data. An inaccessible tree or an ambiguous
// response must never authorize local login. An empty search is returned, not thrown: directories
// that conceal entries from anonymous clients answer the same way, so the bind has to confirm it.
async function lookup(client: Client, config: LdapConnectionConfig, credentials: BindCredentials,
                      logger: AuthLogger): Promise<ExternalAuthFallbackError | undefined> {
    const {dn, username} = credentials;
    try {
        await client.compare(dn, config.rdnAttribute, username);
        return;
    } catch (error) {
        if (error instanceof NoSuchObjectError) {
            try {
                const result = await client.search(config.usersDn, {scope: 'one', attributes: ['1.1'],
                    filter: new EqualityFilter({attribute: config.rdnAttribute, value: username}), timeLimit: 5});
                if (!result.searchEntries.length && !result.searchReferences?.length) {
                    return new ExternalAuthFallbackError('not-found', new BadCredentialsError(), error);
                }
            } catch (probe) {
                if (!(probe instanceof NoSuchObjectError || probe instanceof InsufficientAccessError ||
                    probe instanceof InappropriateAuthError || probe instanceof StrongAuthRequiredError)) throw probe;
                logger.warn('Directory base hidden before bind', {stage: 'lookup', error: probe});
            }
        } else if (!(error instanceof InsufficientAccessError || error instanceof StrongAuthRequiredError ||
            error instanceof InappropriateAuthError || error instanceof UnwillingToPerformError)) throw error;
        logger.warn('Anonymous lookup inconclusive, verifying by bind', {stage: 'lookup', error, fallback: 'denied'});
    }
}

export default class LdapProvider {
    async withBind<T>(config: LdapConnectionConfig, credentials: BindCredentials,
                      operation: (client: Client, startGroupSearch: () => void) => Promise<T>, logger: AuthLogger): Promise<T> {
        const options = {
            url: config.url,
            connectTimeout: 1500,
            timeout: 5000,
            tlsOptions: config.url.startsWith('ldaps:') ? {rejectUnauthorized: true} : undefined
        };
        const target = {
            server: config.url, startTLS: config.startTLS,
            bindDn: config.rdnAttribute + '=<usuario>,' + config.usersDn
        };
        let client: Client | undefined;
        let stage = 'initialize';
        let authenticated = false;
        try {
            client = new Client(options);
            if (config.startTLS) {
                stage = 'StartTLS';
                await client.startTLS({rejectUnauthorized: true});
            }
            stage = 'lookup';
            const absence = await lookup(client, config, credentials, logger);
            stage = 'bind';
            logger.debug('Bind started', target);
            try {
                await client.bind(credentials.dn, credentials.password);
            } catch (error) {
                if (absence && (error instanceof InvalidCredentialsError || error instanceof NoSuchObjectError)
                    && !accountRestricted(error.message)) throw absence;
                throw error;
            }
            authenticated = true;
            stage = 'user search';
            logger.debug('Bind succeeded');
            return await operation(client, () => {
                stage = 'group search';
                logger.debug('Group search started', {groupsDn: config.groupsDn});
            });
        } catch (error) {
            if (error instanceof BadCredentialsError) throw error;
            if (!authenticated && error instanceof ExternalAuthFallbackError) throw error;
            const context = {...target, stage, ...(stage === 'group search' && {groupsDn: config.groupsDn}),
                exception: error, code: (error as NodeJS.ErrnoException)?.code};
            if (!authenticated && stage !== 'initialize' && unavailable(error)) {
                logger.warn('Directory unavailable', {...context, fallback: 'allowed', connectTimeoutMs: options.connectTimeout,
                    operationTimeoutMs: options.timeout});
                throw new ExternalAuthFallbackError('unavailable', new LdapUnavailableError(), error);
            }
            if (error instanceof InvalidCredentialsError || error instanceof NoSuchObjectError ||
                (error instanceof Error && accountRestricted(error.message))) {
                const diagnostic = error.message.replace(/\s*Code: 0x[\da-f]+$/i, '').trim();
                logger.error('Directory rejected request', {...context, error: error.name, fallback: 'denied',
                    diagnostic: diagnostic || 'Sin detalle adicional del servidor LDAP',
                    reason: accountRestricted(diagnostic) ? 'Account locked or disabled' :
                        error instanceof InvalidCredentialsError ? 'Invalid DN or password' : 'Object not found'});
                throw new BadCredentialsError();
            }
            logger.error('LDAP request failed', {...context, fallback: 'denied',
                connectTimeoutMs: options.connectTimeout, operationTimeoutMs: options.timeout});
            throw new LdapUnavailableError();
        } finally {
            if (client) {
                try {
                    await client.unbind();
                } catch (error) {
                    logger.warn('LDAP unbind failed', {...target, stage: 'unbind', error});
                }
            }
        }
    }
}
