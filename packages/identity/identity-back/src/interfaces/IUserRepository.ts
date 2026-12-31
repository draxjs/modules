import {IRole, IUser, IUserCreate, IUserUpdate} from '@drax/identity-share'
import {IDraxCrudRepository} from "@drax/crud-share";

interface IEmailVerificationClaim {
    email: string;
    now: number;
    expiresAt: number;
    cooldownBefore: number;
    code: string;
}

export interface ExternalAccount {
    _id: string;
    username: string;
    active: boolean;
    email: string;
    authProvider?: string;
    authSubject?: string;
    tenant?: string | null;
}

export interface ExternalUpdate {
    name: string;
    email: string;
    authSubject: string;
    role: string;
    tenant: string | null;
}

interface IUserRepository extends IDraxCrudRepository<IUser, IUserCreate, IUserUpdate>{
    findExternalAccounts?(username: string, subject: string, requestedUsername: string): Promise<ExternalAccount[]>;
    syncExternalAccount?(current: ExternalAccount, update: ExternalUpdate): Promise<boolean>;
    findRoleById(id: string): Promise<IRole | null>;
    hasUsersByRoleAndTenantPresence(role: string, assigned: boolean): Promise<boolean>;
    findRoleAndTenantIds(id: string): Promise<{role: string, tenant?: string | null} | null>;
    findById(id: string): Promise<IUser | null>;
    findByUsername(username: string): Promise<IUser | null>;
    findByUsernameWithPassword(username: string): Promise<IUser | null>;
    findByIdWithPassword(id: string): Promise<IUser | null>;
    findByEmail(email: string): Promise<IUser | null>;
    changePassword(id: string, password:string):Promise<Boolean>;
    changeAvatar(id: string, avatarUrl: string): Promise<Boolean>;

    claimEmailVerification(claim: IEmailVerificationClaim): Promise<{email: string, emailCode: string} | null>;
    consumeEmailVerification(code: string, now: number): Promise<boolean>;
    findByEmailCode(code: string): Promise<IUser | null>;
    findByPhoneCode(code: string): Promise<IUser | null>;
    /** Only returns the user while the code is valid: recoveryCodeExpiresAt > now. */
    findByRecoveryCode(code: string, now: number): Promise<IUser | null>;
}

export {IUserRepository, IEmailVerificationClaim}
