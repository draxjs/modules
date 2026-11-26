import type {IGqlClient} from '@drax/common-front';
import type {ILdapLoginProvider, ILdapLoginRequest, ILdapLoginResponse} from '@drax/ldap-share';

export default class LdapGqlProvider implements ILdapLoginProvider {
    constructor(private readonly client: IGqlClient) {}

    async login({username, password}: ILdapLoginRequest): Promise<ILdapLoginResponse> {
        const query = 'mutation ldapLogin($input: AuthInput!) { ldapLogin(input: $input) { accessToken } }';
        const {ldapLogin} = await this.client.mutation(query, {input: {username, password}});
        return ldapLogin;
    }
}
