import type {IRole} from '@drax/identity-share';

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
    resolvedRole?: IRole;
    defaultTenantName?: string;
}

export interface AuthLogger {
    info(event: string, details?: Record<string, unknown>): void;
    warn(event: string, details?: Record<string, unknown>): void;
    debug(event: string, details?: Record<string, unknown>): void;
    error(event: string, details?: Record<string, unknown>): void;
}

export interface IExternalAuthProvider {
    readonly name: string;
    enabled(): boolean;
    createLogger?(requestId?: string, username?: string, password?: string): AuthLogger | undefined;
    authenticate(username: string, password: string, logger?: AuthLogger): Promise<IExternalIdentity>;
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
