import {UserServiceFactory, type AuthLogger, type IExternalAuthProvider, type IExternalIdentity, type ILoginContext} from '@drax/identity-back';
import {resolveLdapRole} from './LdapRoleResolver.js';
import {createLdapLogger} from '../utils/LdapLogger.js';
import type {ILdapLoginRequest} from '@drax/ldap-share';
import {ldapConfig, ldapEnabled} from '../config/LdapConfig.js';
import LdapRepository from '../repository/LdapRepository.js';

export default class LdapService implements IExternalAuthProvider {
    readonly name = 'LDAP';

    constructor(private readonly repository = new LdapRepository()) {}

    enabled(): boolean {
        return ldapEnabled();
    }

    createLogger = createLdapLogger;

    async authenticate(username: string, password: string, logger?: AuthLogger): Promise<IExternalIdentity> {
        logger ??= createLdapLogger(undefined, username, password);
        const config = ldapConfig(logger);
        const identity = await this.repository.authenticate(username, password, logger, config);
        const resolvedRole = await resolveLdapRole(identity.groups, config, logger);
        return {
            subject: identity.dn,
            username: identity.username,
            name: identity.name,
            email: identity.email,
            initialRoleName: resolvedRole.name,
            resolvedRole,
            defaultTenantName: config.defaultTenant
        };
    }

    login(input: ILdapLoginRequest, context: ILoginContext) {
        return UserServiceFactory().auth(input.username, input.password, context, input.rememberMe, this.name);
    }
}
