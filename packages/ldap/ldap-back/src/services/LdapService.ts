import {UserServiceFactory, type IExternalAuthProvider, type IExternalIdentity, type ILoginContext} from '@drax/identity-back';
import type {ILdapLoginRequest} from '@drax/ldap-share';
import {ldapConfig, ldapEnabled} from '../config/LdapConfig.js';
import LdapRepository from '../repository/LdapRepository.js';

export default class LdapService implements IExternalAuthProvider {
    readonly name = 'LDAP';

    constructor(private readonly repository = new LdapRepository()) {}

    enabled(): boolean {
        return ldapEnabled();
    }

    async authenticate(username: string, password: string): Promise<IExternalIdentity> {
        const identity = await this.repository.authenticate(username, password);
        return {
            subject: identity.dn,
            username: identity.username,
            name: identity.name,
            email: identity.email,
            initialRoleName: identity.groupName === null ? undefined : identity.groupName ?? ldapConfig().defaultRole
        };
    }

    login(input: ILdapLoginRequest, context: ILoginContext) {
        return UserServiceFactory().auth(input.username, input.password, context, input.rememberMe, this.name);
    }
}
