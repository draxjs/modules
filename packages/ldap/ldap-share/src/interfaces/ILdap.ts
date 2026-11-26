import type {ILoginRequest, IAuthTokens} from '@drax/identity-share';

export type ILdapLoginRequest = ILoginRequest;
export type ILdapLoginResponse = IAuthTokens;

export interface ILdapLoginProvider {
    login(input: ILdapLoginRequest): Promise<ILdapLoginResponse>;
}

export interface ILdapIdentity {
    dn: string;
    username: string;
    name: string;
    email?: string;
    // Null means a group was returned without a single unambiguous name.
    groupName?: string | null;
}
