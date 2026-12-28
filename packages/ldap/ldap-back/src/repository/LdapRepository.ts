import {DN, EqualityFilter, OrFilter} from 'ldapts';
import {type AuthLogger, BadCredentialsError} from '@drax/identity-back';
import type {ILdapIdentity} from '@drax/ldap-share';
import LdapProvider from '../providers/LdapProvider.js';
import {z} from 'zod';
import {type LdapConnectionConfig, ldapConfig, ldapEnabled} from '../config/LdapConfig.js';
import {createLdapLogger} from '../utils/LdapLogger.js';

export default class LdapRepository {
    constructor(private readonly provider = new LdapProvider()) {}

    async authenticate(username: string, password: string,
                       logger: AuthLogger = createLdapLogger(undefined, username, password),
                       config?: LdapConnectionConfig): Promise<ILdapIdentity> {
        if (!ldapEnabled() || typeof username !== 'string' || !username.trim() || username.length > 256
            || /[\0\r\n]/.test(username) || typeof password !== 'string' || !password.trim()) {
            logger.error('Invalid login input or LDAP disabled', {stage: 'input', fallback: 'denied'});
            throw new BadCredentialsError();
        }
        config ??= ldapConfig(logger);
        const {rdnAttribute} = config;
        const dn = `${new DN({[rdnAttribute]: username}).toString()},${config.usersDn}`;
        const attributes = ['cn', 'uid', 'displayName', 'mail', 'gidNumber', 'pwdAccountLockedTime', 'nsAccountLock', 'userAccountControl'];
        return this.provider.withBind(config, {dn, username, password}, async (client, startGroupSearch) => {
            const {searchEntries, searchReferences} = await client.search(dn, {
                scope: 'base', attributes, sizeLimit: 1, timeLimit: 5
            });
            const entry = !searchReferences?.length && searchEntries.length === 1 ? searchEntries[0] : undefined;
            const identifier = entry?.[rdnAttribute];
            const canonicalUsername = Array.isArray(identifier) && identifier.length === 1 ? identifier[0] : identifier;
            if (typeof canonicalUsername !== 'string' || canonicalUsername.toLowerCase() !== username.toLowerCase() || typeof entry.dn !== 'string' || !entry.dn) {
                logger.error('Invalid user entry', {stage: 'user search', fallback: 'denied', matches: searchEntries.length, requiredAttribute: rdnAttribute,
                    hasDn: typeof entry?.dn === 'string'});
                throw new BadCredentialsError();
            }
            if (String(entry.pwdAccountLockedTime ?? '') || String(entry.nsAccountLock).toLowerCase() === 'true' ||
                (Number(entry.userAccountControl) & 0x12)) {
                logger.error('Account locked or disabled', {stage: 'user search', fallback: 'denied'});
                throw new BadCredentialsError();
            }
            const cn = Array.isArray(entry.cn) ? entry.cn[0] : entry.cn;
            const name = [entry.displayName, cn, canonicalUsername].find(
                (value): value is string => typeof value === 'string' && Boolean(value.trim()));
            const mail = Array.isArray(entry.mail) ? entry.mail[0] : entry.mail;
            const email = typeof mail === 'string' && z.email().safeParse(mail).success ? mail : undefined;
            const gid = Array.isArray(entry.gidNumber) ? entry.gidNumber[0] : entry.gidNumber;
            logger.debug('User found', {mail: email ? 'valid' : mail ? 'invalid' : 'missing', hasGid: Boolean(gid)});
            const filters = ['member', 'uniqueMember'].map(attribute => new EqualityFilter({attribute, value: entry.dn}));
            if (typeof gid === 'string' && gid) filters.push(new EqualityFilter({attribute: 'gidNumber', value: gid}));
            const uid = Array.isArray(entry.uid) ? entry.uid[0] : entry.uid;
            if (typeof uid === 'string' && uid) filters.push(new EqualityFilter({attribute: 'memberUid', value: uid}));
            startGroupSearch();
            const result = await client.search(config.groupsDn, {
                scope: 'sub', filter: new OrFilter({filters}), attributes: ['cn'], timeLimit: 5
            });
            if (result.searchReferences?.length) throw new Error('Incomplete LDAP group search with referrals');
            const groups = result.searchEntries.map(group => {
                const value = group.cn;
                if (typeof value !== 'string' || !value.trim()) {
                    logger.error('Unreadable or ambiguous group name', {stage: 'group search', fallback: 'denied'});
                    throw new BadCredentialsError();
                }
                return value.trim();
            });
            logger.debug('Group search completed', {groups});
            return {dn: entry.dn, username: canonicalUsername, name, email, groups, groupName: groups[0]};
        }, logger);
    }
}
