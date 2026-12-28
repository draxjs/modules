import {type AuthLogger, BadCredentialsError, RoleServiceFactory} from '@drax/identity-back';
import LdapUnavailableError from '../errors/LdapUnavailableError.js';
import {normalizeName} from '../config/LdapRoleMapping.js';
import {LdapConfig, type LdapConnectionConfig} from '../config/LdapConfig.js';

export async function resolveLdapRole(groups: string[], config: LdapConnectionConfig, logger: AuthLogger) {
    const membership = new Set(groups.map(normalizeName));
    const mapping = config.roleMapping.find(pair => membership.has(pair.group));
    const context = {stage: 'role resolution', groups, mapping, fallback: 'denied'};
    const roles = await RoleServiceFactory().fetchAll().catch(error => {
        logger.error('Failed to load roles', {...context, error});
        throw new LdapUnavailableError();
    });
    function find(name: string | undefined, strategy: string, variable?: string) {
        const matches = name ? roles.filter(role => normalizeName(role.name) === normalizeName(name)) : [];
        const details = {...context, strategy, role: name, variable, matches: matches.length};
        if (matches.length > 1 || (!matches.length && variable)) {
            logger.error('Role resolution failed', {...details, reason: matches.length ? 'Ambiguous role' :
                name ? 'Role not found' : 'No default role configured'});
            throw new BadCredentialsError();
        }
        logger.debug('Role lookup', details);
        return matches[0];
    }
    if (mapping) return find(mapping.role, 'mapping', LdapConfig.RoleMapping);
    for (const group of groups) {
        const role = find(group, 'direct');
        if (role) return role;
    }
    return find(config.defaultRole, 'default', LdapConfig.DefaultRole);
}
