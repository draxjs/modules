import {DN, EqualityFilter} from 'ldapts';
import {BadCredentialsError} from '@drax/identity-back';
import type {ILdapIdentity} from '@drax/ldap-share';
import LdapProvider from '../providers/LdapProvider.js';
import {z} from 'zod';
import {ldapConfig, ldapEnabled} from '../config/LdapConfig.js';
export default class LdapRepository {
    constructor(private readonly provider = new LdapProvider()) {}

    async authenticate(username: string, password: string): Promise<ILdapIdentity> {
        if (!ldapEnabled() || typeof username !== 'string' || !username.trim() || username.length > 256
            || /[\0\r\n]/.test(username) || typeof password !== 'string' || !password.trim()) {
            throw new BadCredentialsError();
        }
        const config = ldapConfig();
        const dn = `${new DN({cn: username}).toString()},${config.usersDn}`;
        return this.provider.withBind(config, dn, password, async client => {
            const {searchEntries} = await client.search(dn, {
                scope: 'base', attributes: ['cn', 'mail', 'gidNumber'], sizeLimit: 1, timeLimit: 5
            });
            const entry = searchEntries.length === 1 ? searchEntries[0] : undefined;
            const canonicalName = entry && (Array.isArray(entry.cn) ? entry.cn[0] : entry.cn);
            if (typeof canonicalName !== 'string' || !canonicalName.trim() || typeof entry.dn !== 'string') throw new BadCredentialsError();
            const mail = Array.isArray(entry.mail) ? entry.mail[0] : entry.mail;
            const email = typeof mail === 'string' && z.email().safeParse(mail).success ? mail : undefined;
            const gid = Array.isArray(entry.gidNumber) ? entry.gidNumber[0] : entry.gidNumber;
            let groupName: ILdapIdentity['groupName'];
            if (typeof gid === 'string' && gid) {
                const groups = await client.search(config.groupsDn, {
                    scope: 'sub', filter: new EqualityFilter({attribute: 'gidNumber', value: gid}),
                    attributes: ['cn'], sizeLimit: 2, timeLimit: 5
                });
                if (groups.searchEntries.length > 0) {
                    const cn = groups.searchEntries[0].cn;
                    groupName = groups.searchEntries.length === 1 && typeof cn === 'string' && cn.trim() ? cn : null;
                }
            }
            return {dn: entry.dn, username: canonicalName, name: canonicalName, email, groupName};
        });
    }
}
