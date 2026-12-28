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
    groups: string[];
    // Retained for consumers of the previous single-group response.
    groupName?: string | null;
}
