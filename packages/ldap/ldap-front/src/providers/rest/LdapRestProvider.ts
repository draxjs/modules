import type {IHttpClient} from '@drax/common-front';
import type {ILdapLoginProvider, ILdapLoginRequest, ILdapLoginResponse} from '@drax/ldap-share';

export default class LdapRestProvider implements ILdapLoginProvider {
    constructor(private readonly client: IHttpClient) {}

    async login(input: ILdapLoginRequest): Promise<ILdapLoginResponse> {
        return await this.client.post('/api/ldap/login', input, {removeHeaders: ['Authorization']}) as ILdapLoginResponse;
    }
}
