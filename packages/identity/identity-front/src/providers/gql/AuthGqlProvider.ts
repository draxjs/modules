import type {IGqlClient} from '@drax/common-front'
import type {IAuthProvider} from "../../interfaces/IAuthProvider.ts";
import type {IAuthFullUser} from "../../interfaces/IAuthFullUser";
import type {ILoginResponse} from "../../interfaces/ILoginResponse";
import type {IPasswordPolicy} from "../../interfaces/IPasswordPolicy";
import type {IUserRegistration} from "../../interfaces/IUserRegistration";
import type {IRegistrationOptions} from "../../interfaces/IRegistrationOptions";
import type {IRegistrationResponse} from "../../interfaces/IRegistrationResponse";
import type {IVerificationResendResponse} from "../../interfaces/IVerificationResendResponse";

class AuthGqlProvider implements IAuthProvider {

    gqlClient: IGqlClient

    constructor(gqlClient: IGqlClient) {
        this.gqlClient = gqlClient
    }

    setHttpClientToken(token: string): void {
        this.gqlClient.addHeader('Authorization', `Bearer ${token}`)
    }

    removeHttpClientToken(): void {
        this.gqlClient.removeHeader('Authorization')
    }

    logout(): void {
        this.removeHttpClientToken()
    }

    async login(username: string, password: string): Promise<ILoginResponse> {

        const query: string = `mutation auth($input: AuthInput) { auth(input: $input) {accessToken} }`
        const variables = {input: {username, password}}
        let data = await this.gqlClient.mutation(query, variables)
        const {accessToken} = data.auth
        this.setHttpClientToken(accessToken)
        return {accessToken}
    }

    async switchTenant(tenantId: string): Promise<ILoginResponse> {
        const query: string = `mutation switchTenant($input: SwitchTenantInput) { switchTenant(input: $input) {accessToken} }`
        const variables = {input: {tenantId}}
        let data = await this.gqlClient.mutation(query, variables)
        const {accessToken} = data.auth
        this.setHttpClientToken(accessToken)
        return {accessToken}
    }

    async me(): Promise<IAuthFullUser> {
        const query: string = `query me { me {id, username, email, phone, role {id, name, permissions}, avatar} }`
        let data = await this.gqlClient.query(query)
        return data.me
    }

    async registrationOptions(): Promise<IRegistrationOptions> {
        // Registration options are REST-only; this provider has no REST client and registration is unsupported.
        return {tenantRequired: false}
    }

    passwordPolicy(): Promise<IPasswordPolicy> {
        throw new Error('Not implemented')
    }

    async changeOwnPassword(currentPassword: string, newPassword: string): Promise<boolean> {
        const query: string = `mutation changeOwnPassword($currentPassword: String!, $newPassword: String!) 
        { changeOwnPassword(currentPassword: $currentPassword, newPassword: $newPassword) }`
        const variables = {currentPassword, newPassword}
        let data = await this.gqlClient.mutation(query, variables)
        return data.changeOwnPassword === true
    }

    async changeUserPassword(currentPassword: string, newPassword: string): Promise<boolean> {
        const query: string = `mutation changeUserPassword($userId: ID!, $newPassword: String!) 
        { changeUserPassword(userId: $userId, newPassword: $newPassword) }`
        const variables = {currentPassword, newPassword}
        let data = await this.gqlClient.mutation(query, variables)
        return data.changeUserPassword === true
    }

    async changeAvatar(file: Blob): Promise<boolean> {
        //const query: string = `mutation changeAvatar( $file: File!) { changeAvatar }`
        const operations = `{ "query": "mutation ($file: File!) { changeAvatar(file: $file) }", "variables": { "file": null } }`
        const data = new FormData()
        data.append("operations", operations)
        const map = `{"0": ["variables.file"]}`
        data.append("map", map)
        data.append("0", file)
        let result = await this.gqlClient.upload(data)
        return result.changeAvatar === true
    }

    recoveryPasswordComplete(recoveryCode: string, newPassword: string): Promise<boolean> {
        throw new Error('Not implemented')
    }

    recoveryPasswordRequest(email: string): Promise<boolean> {
        throw new Error('Not implemented')
    }

    async resendVerificationEmail(email: string): Promise<IVerificationResendResponse> {
        throw new Error('resendVerificationEmail is not implemented for GraphQL')
    }

    register(form: IUserRegistration): Promise<IRegistrationResponse> {
        throw new Error('Not implemented')
    }
}

export default AuthGqlProvider
