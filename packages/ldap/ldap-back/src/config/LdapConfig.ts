import type {AuthLogger} from '@drax/identity-back';
import {DraxConfig} from '@drax/common-back';
import {parseRoleMapping} from './LdapRoleMapping.js';
import {z} from 'zod';
import LdapUnavailableError from '../errors/LdapUnavailableError.js';

enum LdapConfig {
    Enabled = 'DRAX_LDAP_ENABLED',
    Debug = 'DRAX_LDAP_DEBUG',
    Url = 'DRAX_LDAP_URL',
    UsersDn = 'DRAX_LDAP_USERS_DN',
    RdnAttribute = 'DRAX_LDAP_RDN_ATTRIBUTE',
    GroupsDn = 'DRAX_LDAP_GROUPS_DN',
    StartTLS = 'DRAX_LDAP_STARTTLS',
    RoleMapping = 'DRAX_LDAP_ROLE_MAPPING',
    DefaultTenant = 'DRAX_LDAP_DEFAULT_TENANT',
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
    rdnAttribute: z.enum(['cn', 'uid']),
    groupsDn: z.string().trim().min(1),
    startTLS: z.boolean(),
    defaultTenant: z.string().trim().optional(),
    defaultRole: z.string().trim().optional(),
    roleMapping: z.string().optional().transform((raw, ctx) => {
        try {
            return parseRoleMapping(raw);
        } catch (error) {
            ctx.addIssue({code: 'custom', message: 'DRAX_LDAP_ROLE_MAPPING: ' +
                (error instanceof SyntaxError ? 'Invalid JSON' : (error as Error).message)});
            return z.NEVER;
        }
    })
}).refine(config => !config.startTLS || config.url.startsWith('ldap:'), {
    message: 'StartTLS requires an ldap:// URL', path: ['startTLS']
});

export function ldapEnabled(): boolean {
    return DraxConfig.getOrLoad(LdapConfig.Enabled, 'boolean', false);
}

export function ldapConfig(logger?: AuthLogger) {
    try {
        return ldapConfigSchema.parse({
            url: DraxConfig.getOrLoad(LdapConfig.Url),
            usersDn: DraxConfig.getOrLoad(LdapConfig.UsersDn),
            rdnAttribute: DraxConfig.getOrLoad(LdapConfig.RdnAttribute, 'string', 'cn'),
            groupsDn: DraxConfig.getOrLoad(LdapConfig.GroupsDn),
            startTLS: DraxConfig.getOrLoad(LdapConfig.StartTLS, 'boolean', false),
            roleMapping: DraxConfig.get(LdapConfig.RoleMapping) ?? process.env[LdapConfig.RoleMapping],
            defaultTenant: DraxConfig.getOrLoad(LdapConfig.DefaultTenant),
            defaultRole: DraxConfig.getOrLoad(LdapConfig.DefaultRole)
        });
    } catch (error) {
        const issues = error instanceof z.ZodError
            ? error.issues.map(({path, message}) => ({field: path.join('.'), message}))
            : [{field: 'settings', message: 'Unable to load LDAP settings'}];
        if (logger) logger.error('LDAP configuration failed', {stage: 'configuration', fallback: 'denied', issues,
            stack: error instanceof Error ? error.stack?.split('\n').filter(line => line.trim().startsWith('at ')) : undefined});
        else console.error('[LDAP]', {level: 'error', time: new Date().toISOString(), stage: 'configuration', issues});
        throw new LdapUnavailableError();
    }
}

export type LdapConnectionConfig = ReturnType<typeof ldapConfig>;
