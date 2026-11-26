import {DraxConfig} from '@drax/common-back';
import {z} from 'zod';
import LdapUnavailableError from '../errors/LdapUnavailableError.js';

enum LdapConfig {
    Enabled = 'DRAX_LDAP_ENABLED',
    Url = 'DRAX_LDAP_URL',
    UsersDn = 'DRAX_LDAP_USERS_DN',
    GroupsDn = 'DRAX_LDAP_GROUPS_DN',
    StartTLS = 'DRAX_LDAP_STARTTLS',
    DefaultRole = 'DRAX_LDAP_DEFAULT_ROLE'
}

export {LdapConfig};

const ldapConfigSchema = z.object({
    url: z.url().refine(value => {
        const url = new URL(value);
        return ['ldap:', 'ldaps:'].includes(url.protocol) && !url.username && !url.password
            && !url.search && !url.hash && ['', '/'].includes(url.pathname);
    }),
    usersDn: z.string().trim().min(1),
    groupsDn: z.string().trim().min(1),
    startTLS: z.boolean(),
    defaultRole: z.string().trim().min(1).optional()
}).refine(config => !config.startTLS || config.url.startsWith('ldap:'));

export function ldapEnabled(): boolean {
    return DraxConfig.getOrLoad(LdapConfig.Enabled, 'boolean', false);
}

export function ldapConfig() {
    try {
        return ldapConfigSchema.parse({
            url: DraxConfig.getOrLoad(LdapConfig.Url),
            usersDn: DraxConfig.getOrLoad(LdapConfig.UsersDn),
            groupsDn: DraxConfig.getOrLoad(LdapConfig.GroupsDn),
            startTLS: DraxConfig.getOrLoad(LdapConfig.StartTLS, 'boolean', false),
            defaultRole: DraxConfig.getOrLoad(LdapConfig.DefaultRole)
        });
    } catch {
        throw new LdapUnavailableError();
    }
}

export type LdapConnectionConfig = ReturnType<typeof ldapConfig>;
