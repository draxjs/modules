export interface ILoginContext {
    ip?: string;
    userAgent?: string;
    requestId?: string;
}

export interface IExternalIdentity {
    subject: string;
    username: string;
    name: string;
    email?: string;
    initialRoleName?: string;
}

export interface IExternalAuthProvider {
    readonly name: string;
    enabled(): boolean;
    authenticate(username: string, password: string): Promise<IExternalIdentity>;
}

let provider: IExternalAuthProvider | undefined;

export function registerExternalAuthProvider(externalProvider: IExternalAuthProvider): void {
    if (provider && provider !== externalProvider) {
        throw new Error('Identity already has an external login provider');
    }
    provider = externalProvider;
}

export function getExternalAuthProvider(name?: string): IExternalAuthProvider | undefined {
    if (provider?.enabled() && (name === undefined || provider.name === name)) return provider;
}

export function isExternalAuthOrigin(origin?: string): boolean {
    return Boolean(origin && provider?.name === origin);
}
