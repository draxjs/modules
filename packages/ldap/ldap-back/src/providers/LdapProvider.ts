import {Client, InvalidCredentialsError, NoSuchObjectError} from 'ldapts';
import {BadCredentialsError} from '@drax/identity-back';
import type {LdapConnectionConfig} from '../config/LdapConfig.js';
import LdapUnavailableError from '../errors/LdapUnavailableError.js';

export default class LdapProvider {
    async withBind<T>(config: LdapConnectionConfig, dn: string, password: string, operation: (client: Client) => Promise<T>): Promise<T> {
        const client = new Client({
            url: config.url,
            connectTimeout: 1500,
            timeout: 5000,
            tlsOptions: config.url.startsWith('ldaps:') ? {rejectUnauthorized: true} : undefined
        });
        try {
            if (config.startTLS) await client.startTLS({rejectUnauthorized: true});
            await client.bind(dn, password);
            return await operation(client);
        } catch (error) {
            if (error instanceof BadCredentialsError || error instanceof InvalidCredentialsError || error instanceof NoSuchObjectError) {
                throw new BadCredentialsError();
            }
            throw new LdapUnavailableError();
        } finally {
            await client.unbind().catch(() => {});
        }
    }
}
