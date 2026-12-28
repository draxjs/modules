import {ValidationError} from '@drax/common-back';
import {TenantPolicy, type ITenant, type IUser} from '@drax/identity-share';
import type {IUserRepository} from '../interfaces/IUserRepository.js';
import type {AuthLogger, IExternalIdentity} from './ExternalAuthProvider.js';
import TenantServiceFactory from '../factory/TenantServiceFactory.js';
import RoleServiceFactory from '../factory/RoleServiceFactory.js';
import BadCredentialsError from '../errors/BadCredentialsError.js';
import {UserBaseSchema} from '../schemas/UserSchema.js';

function duplicate(error: unknown) {
    return (error as {code?: number})?.code === 11000 ||
        (error instanceof ValidationError && error.errors.some(item => item.reason === 'validation.unique'));
}

async function defaultTenant(name: string, logger?: AuthLogger): Promise<ITenant> {
    const service = TenantServiceFactory();
    const find = async () => {
        const matches = (await service.fetchAll()).filter(t => t.name.trim().toLowerCase() === name.toLowerCase());
        if (matches.length > 1) throw new Error('Ambiguous default tenant name');
        return matches[0];
    };
    const found = await find();
    if (found) return found;
    try {
        return await service.create({name, active: true});
    } catch (error) {
        // Both stores enforce unique names. Re-read only after a concurrent insert.
        if (!duplicate(error)) throw error;
        logger?.warn('Concurrent tenant creation', {name, error});
        const concurrent = await find();
        if (!concurrent) throw error;
        return concurrent;
    }
}

async function resolveTenant(policy: TenantPolicy, current: string | null | undefined,
                             name: string | undefined, logger?: AuthLogger): Promise<string | null> {
    if (policy === TenantPolicy.Forbidden) return null;
    if (policy !== TenantPolicy.Optional && policy !== TenantPolicy.Required) throw new Error('Invalid tenant policy');
    if (current == null && !name) {
        if (policy === TenantPolicy.Required) throw new Error('Required tenant is not configured');
        return null;
    }
    const tenant = current != null ? await TenantServiceFactory().findById(current) : await defaultTenant(name!, logger);
    if (!tenant?._id) throw new Error('Tenant reference not found');
    if (tenant.active === false) throw new Error('Tenant is disabled');
    logger?.debug('Tenant resolved', {tenant: tenant.name, retained: current != null});
    return tenant._id.toString();
}

export async function syncExternalUser(repository: IUserRepository, provider: string, requestedUsername: string, identity: IExternalIdentity,
                                       logger?: AuthLogger): Promise<IUser> {
    const context: Record<string, unknown> = {stage: 'account lookup', fallback: 'denied', role: identity.initialRoleName};
    try {
        if (!identity.subject || !identity.username) throw new Error('Missing external identity');
        if (!repository.findExternalAccounts || !repository.syncExternalAccount) throw new Error('Unsupported user repository');
        const role = identity.resolvedRole ?? (identity.initialRoleName && await RoleServiceFactory().findByName(identity.initialRoleName));
        if (!role?._id) throw new Error('Role not found');
        const roleId = role._id.toString();
        const policy = role.tenantPolicy ?? TenantPolicy.Optional;
        Object.assign(context, {role: role.name, policy});
        for (let attempt = 0; attempt < 2; attempt++) {
            context.stage = 'account lookup';
            const accounts = await repository.findExternalAccounts(identity.username, identity.subject, requestedUsername);
            const current = accounts[0];
            if (accounts.length > 1 || (current && current.username !== identity.username)) throw new Error('Ambiguous identity');
            if (current && !current.active) throw new Error('Local account disabled');
            if (current?.authProvider && current.authProvider !== provider) throw new Error('Provider mismatch');
            if ((current?.authProvider || current?.authSubject != null) && current.authSubject !== identity.subject) {
                throw new Error('External subject mismatch');
            }
            context.stage = 'profile validation';
            const email = identity.email ?? current?.email;
            const profile = UserBaseSchema.safeParse({username: identity.username, name: identity.name, role: roleId, email});
            if (!profile.success) {
                context.fields = profile.error.issues.map(issue => issue.path.join('.'));
                throw new Error('Invalid external user profile');
            }
            Object.assign(context, {stage: 'tenant resolution', existingTenant: current?.tenant ?? null,
                defaultTenant: policy !== TenantPolicy.Forbidden && current?.tenant == null ? identity.defaultTenantName : undefined});
            const tenant = await resolveTenant(policy, current?.tenant, identity.defaultTenantName, logger);
            const update = {name: identity.name, email, role: roleId, tenant, authSubject: identity.subject};
            Object.assign(context, {stage: 'synchronization', tenant});
            let id: string;
            if (current) {
                // Only the directory-owned fields change. Local accounts retain their origin and hash.
                if (!await repository.syncExternalAccount(current, update)) {
                    logger?.warn('Concurrent account update', context);
                    continue;
                }
                id = current._id;
            } else {
                try {
                    const user = await repository.create({...update, username: identity.username, active: true,
                        origin: provider, authProvider: provider, phone: ''});
                    id = user._id.toString();
                } catch (error) {
                    if (!duplicate(error) || attempt) throw error;
                    logger?.warn('Concurrent account creation or duplicate email', {...context, error});
                    continue;
                }
            }
            const user = await repository.findByIdWithPassword(id);
            if (!user?.active || user.authSubject !== identity.subject || user.role?._id?.toString() !== roleId ||
                user.tenant?.active === false || (user.tenant?._id?.toString() ?? null) !== tenant) {
                throw new Error('Stored account or assignment changed during synchronization');
            }
            logger?.info(current ? 'User synchronized' : 'User registered', {role: role.name, policy, tenant});
            return user;
        }
        throw new Error('Concurrent account change');
    } catch (error) {
        logger?.error('External account synchronization failed', {...context, error});
        throw new BadCredentialsError();
    }
}
