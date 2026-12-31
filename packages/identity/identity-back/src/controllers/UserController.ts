import type {IUser, IUserUpdate, IUserCreate, ILoginRequest} from "@drax/identity-share";
import {AbstractFastifyController} from "@drax/crud-back";
import RegistrationCompleteHtml from "../html/RegistrationCompleteHtml.js";
import {
    DraxConfig,
    StoreManager,
    multipartUploadOptions,
    ValidationError,
    UnauthorizedError, SecuritySensitiveError, BadRequestError, ZodErrorToValidationError,
} from "@drax/common-back";

import UserServiceFactory from "../factory/UserServiceFactory.js";
import RoleServiceFactory from "../factory/RoleServiceFactory.js";
import UserService from "../services/UserService.js";
import UserPermissions from "../permissions/UserPermissions.js";
import BadCredentialsError from "../errors/BadCredentialsError.js";
import ExternalAuthUnavailableError from '../errors/ExternalAuthUnavailableError.js';
import type {ILoginContext} from '../services/ExternalAuthProvider.js';
import {IdentityConfig} from "../config/IdentityConfig.js";
import UserEmailService from "../services/UserEmailService.js";
import {IDraxCrudEvent, IDraxFieldFilter} from "@drax/crud-share";
import TenantServiceFactory from "../factory/TenantServiceFactory.js";
import {CustomRequest} from "@drax/crud-back";
import PasswordPolicyServiceFactory from "../factory/PasswordPolicyServiceFactory.js";
import {LoginBodyRequestSchema, RefreshTokenBodyRequestSchema} from "../schemas/LoginSchema.js";
import {RegisterBodyRequestSchema} from "../schemas/RegisterSchema.js";
import UserVerificationServiceFactory from '../factory/UserVerificationServiceFactory.js';
import VerificationResendRateLimiter from '../middleware/VerificationResendRateLimiter.js';
import {assertUserInSessionTenant} from '../utils/AssertUserInSessionTenant.js';
import {assertManageableRole} from '../utils/AssertManageableRole.js';
import {avatarDir, avatarUrl} from '../utils/AvatarStorage.js';
import {z} from 'zod';


class UserController extends AbstractFastifyController<IUser, IUserCreate, IUserUpdate> {

    protected service: UserService
    private readonly verificationResendLimiter = new VerificationResendRateLimiter()

    constructor() {
        super(UserServiceFactory(), UserPermissions)
        this.tenantField = "tenant";
        this.tenantFilter = true;
        this.entityName = 'User'
    }

    protected authenticate(input: ILoginRequest, context: ILoginContext) {
        return this.service.auth(input.username, input.password, context, input.rememberMe)
    }

    async auth(request, reply) {
        try {
            const parsed = LoginBodyRequestSchema.safeParse(request.body);
            if (!parsed.success) return reply.code(400).send({error: 'error.validation'});
            const {user, session, ...tokens} = await this.authenticate(parsed.data, {
                userAgent: request.headers['user-agent'], ip: request.ip, requestId: request.id
            })
            return tokens
        } catch (e) {
            if (e instanceof BadCredentialsError || e instanceof ExternalAuthUnavailableError) {
                reply.code(e.statusCode)
                return reply.send(e.body)
            }
            console.error('/api/auth error', e)
            reply.code(500)
            return reply.send({error: 'error.server'})
        }
    }

    async refresh(request, reply) {
        const parsed = RefreshTokenBodyRequestSchema.safeParse(request.body);
        if (!parsed.success) return reply.code(400).send({error: 'error.validation'});
        try {
            return await this.service.refresh(parsed.data.refreshToken);
        } catch (e) {
            if (e instanceof BadCredentialsError) return reply.code(e.statusCode).send(e.body);
            return this.replyError(e, reply);
        }
    }

    async logout(request, reply) {
        const parsed = RefreshTokenBodyRequestSchema.safeParse(request.body);
        if (!parsed.success) return reply.code(400).send({error: 'error.validation'});
        try {
            await this.service.logout(parsed.data.refreshToken);
            return {success: true};
        } catch (e) {
            return this.replyError(e, reply);
        }
    }

    async passwordPolicy(request, reply) {
        try {
            const passwordPolicyService = PasswordPolicyServiceFactory()
            return await passwordPolicyService.getFinalPolicy()
        } catch (e) {
            return this.replyError(e, reply)
        }
    }

    async me(request, reply) {
        try {
            if (request.authUser) {
                const userService = UserServiceFactory()
                let user = await userService.findById(request.rbac.userId)
                user.password = undefined
                delete user.password

                //handle SwitchTenant setted in accessToken
                if (request.authUser.tenantId != user?.tenant?._id) {
                    const tenantService = TenantServiceFactory()
                    const tenant = await tenantService.findById(request.authUser.tenantId)
                    if (tenant) {
                        user.tenant = tenant
                    }
                }

                return user

            } else {
                throw new UnauthorizedError()

            }
        } catch (e) {
            return this.replyError(e, reply)
        }
    }

    async onUserEvent(request: CustomRequest, action: string, resourceId: string = null, detail: string = null, userOverride: { id?: string, username?: string } | null = null) {
        const requestData = this.extractRequestData(request)
        if ((!requestData.user.id || !requestData.user.username) && userOverride) {
            requestData.user = {
                ...requestData.user,
                ...userOverride,
            }
        }
        const eventData: IDraxCrudEvent = {
            action: action,
            entity: this.entityName,
            resourceId: resourceId.toString(),
            postItem: null,
            preItem: null,
            detail: detail,
            timestamp: new Date(),
            ...requestData
        }
        this.eventEmitter.emitCrudEvent(eventData)
    }

    async switchTenant(request, reply) {
        try {

            request.rbac.assertPermission(UserPermissions.SwitchTenant)

            if (request.authUser && request.token) {
                const tenantId = request.body.tenantId


                const tenant = tenantId ? await TenantServiceFactory().findById(tenantId) : undefined;

                const tenantName = tenant?.name;
                const userService = UserServiceFactory()
                let {accessToken} = await userService.switchTenant(request.token, tenantId, tenantName)

                const username = request.rbac.username
                const detail = `User ${username} switched to tenant "${tenantName}" (ID: ${tenantId})`;
                this.onUserEvent(request, 'switchTenant', request.rbac.userId, detail)

                return {accessToken}
            } else {
                throw new UnauthorizedError()
            }
        } catch (e) {
            return this.replyError(e, reply)
        }
    }

    async paginate(request, reply) {
        try {
            request.rbac.assertPermission(UserPermissions.View)
            const page = request.query.page
            const limit = request.query.limit
            const orderBy = request.query.orderBy
            const order = request.query.order
            const search = request.query.search
            const userService = UserServiceFactory()
            const filters: IDraxFieldFilter[] = this.parseFilters(request.query.filters)
            if (request.rbac.getAuthUser.tenantId) {
                filters.push({field: 'tenant', operator: 'eq', value: request.rbac.getAuthUser.tenantId})
            }
            let paginateResult = await userService.paginate({page, limit, orderBy, order, search, filters})
            for (let item of paginateResult.items) {
                item.password = undefined
                delete item.password
            }

            return paginateResult
        } catch (e) {
            return this.replyError(e, reply)
        }
    }


    async search(request, reply) {
        try {
            request.rbac.assertPermission(UserPermissions.View)
            const filters = []
            if (request.rbac.getAuthUser.tenantId) {
                filters.push({field: 'tenant', operator: 'eq', value: request.rbac.getAuthUser.tenantId})
            }
            const search = request.query.search
            let item = await this.service.search(search, 1000, filters)
            return item
        } catch (e) {
            return this.replyError(e, reply)
        }
    }

    async registrationOptions(request, reply) {
        return {
            tenantRequired: DraxConfig.getOrLoad(IdentityConfig.RegistrationTenantEnabled, 'boolean', false)
        }
    }

    async register(request, reply) {
        try {
            if (request.authUser || request.rbac.userId) {
                throw new UnauthorizedError()
            }

            const parsed = RegisterBodyRequestSchema.safeParse(request.body)
            if (!parsed.success) {
                throw ZodErrorToValidationError(parsed.error, request.body)
            }
            const {tenantName, ...registration} = parsed.data
            const tenantRequired = DraxConfig.getOrLoad(IdentityConfig.RegistrationTenantEnabled, 'boolean', false)
            if (tenantRequired && !tenantName?.trim()) {
                throw new ValidationError([{field: 'tenantName', reason: 'validation.required'}])
            }
            // Only public registration fields are accepted; role and tenant IDs are server-owned.
            const payload: IUserCreate = {
                ...registration,
                phone: registration.phone ?? '',
                role: '',
                origin: 'Registry',
                active: false,
                tenant: null,
            }

            const defaultRole = DraxConfig.getOrLoad(IdentityConfig.defaultRole)

            if (!defaultRole) {
                throw new ValidationError([{field: 'username', reason: 'Default role not found'}])
            }

            const roleService = RoleServiceFactory()
            const role = await roleService.findByName(defaultRole)

            if (!role) {
                throw new ValidationError([{field: 'role', reason: 'Role not found'}])
            }

            payload.role = role._id.toString()

            const userService = UserServiceFactory()
            let user = await userService.register(payload, tenantRequired ? tenantName?.trim() : undefined)

            if (user) {
                const detail = `User ${user?.username} registered successfully.`;
                this.onUserEvent(request, 'register', user._id.toString(), detail, {id: user._id.toString(), username: user.username})

                const verificationEmailSent = await UserVerificationServiceFactory().send(user.email)

                return {
                    success: true,
                    message: 'User registered successfully.',
                    verificationEmailSent,
                }
            }


        } catch (e) {
            return this.replyError(e, reply)
        }
    }

    async resendVerification(request, reply) {
        const allowed = this.verificationResendLimiter.allow(request.ip)
        const parsed = z.object({email: z.email()}).safeParse(request.body)
        if (allowed && parsed.success) {
            await UserVerificationServiceFactory().send(parsed.data.email)
        }
        return {success: true, message: 'If an account is pending verification, activation instructions will be sent.'}
    }

    async verifyEmail(request, reply) {
        try {
            const emailCode = request.params.code
            const userService = UserServiceFactory()
            const r = await userService.verifyEmail(emailCode)
            if (r) {
                const html = RegistrationCompleteHtml
                reply.header('Content-Type', 'text/html; charset=utf-8').send(html)
            }
        } catch (e) {
            return this.replyError(e, reply)
        }
    }

    async verifyPhone(request, reply) {
        try {
            const phoneCode = request.params.code
            const userService = UserServiceFactory()
            return await userService.verifyPhone(phoneCode)
        } catch (e) {
            return this.replyError(e, reply)
        }
    }

    async create(request, reply) {
        try {
            request.rbac.assertPermission(UserPermissions.Create)
            const payload = request.body
            if (payload.role !== undefined) assertManageableRole(payload.role, request.rbac)

            payload.origin ??= 'Admin'

            const userService = UserServiceFactory()
            let user = await userService.create(payload, request.rbac.getAuthUser.tenantId)
            this.onCreated(request, user)
            return user
        } catch (e) {
            return this.replyError(e, reply)
        }
    }

    async update(request, reply) {
        try {
            request.rbac.assertPermission(UserPermissions.Update)
            const id = request.params.id
            const payload = request.body

            const userService = UserServiceFactory()
            let preUser = await userService.findById(id)
            assertUserInSessionTenant(preUser, request.rbac)
            assertManageableRole(preUser?.role, request.rbac)
            if (payload.role !== undefined) assertManageableRole(payload.role, request.rbac)
            let user = await userService.update(id, payload, request.rbac.getAuthUser.tenantId)
            this.onUpdated(request, preUser, user)
            return user
        } catch (e) {
            return this.replyError(e, reply)
        }
    }

    async delete(request, reply) {
        try {
            request.rbac.assertPermission(UserPermissions.Delete)
            const id = request.params.id
            const userService = UserServiceFactory()
            let preUser = await userService.findById(id)
            assertUserInSessionTenant(preUser, request.rbac)
            assertManageableRole(preUser?.role, request.rbac)
            let r: boolean = await userService.delete(id)
            if (r) {
                this.onDeleted(request, preUser)
                return reply.send({
                    id: id,
                    message: 'Item deleted successfully',
                    deleted: true,
                    deletedAt: new Date(),
                })
            } else {
                return reply.send({
                    id: id,
                    message: 'Item not deleted',
                    deleted: false,
                    deletedAt: new Date(),
                })
            }
        } catch (e) {
            return this.replyError(e, reply)
        }
    }

    async passwordRecoveryRequest(request, reply) {
        //let message = 'Si el correo electrónico existe, se han enviado instrucciones.'
        let message = 'user.events.recoveryPasswordInfo'

        try {
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
            const email = request.body.email

            if (!email || !emailRegex.test(email)) {
                throw new ValidationError([{field: 'email', reason: 'validation.email.invalid'}])
            }

            const userService = UserServiceFactory()
            const user = await userService.findByEmail(email)
            const code = await userService.recoveryCode(email)

            if (code) {
                await UserEmailService.recoveryCode(code, email)
            }

            const detail = `User ${user?.username} request a password recovery .`;
            this.onUserEvent(request, 'passwordRecoveryRequest', user?._id, detail, {id: user?._id?.toString(), username: user?.username})

            return reply.send({message})

        } catch (e) {
            console.error("ERROR RECOVERY", e)
            if (e instanceof SecuritySensitiveError) {
                return reply.send({message})
            } else {
                return this.replyError(e, reply)
            }
        }
    }

    async recoveryPasswordComplete(request, reply) {

        try {
            const recoveryCode = request.body.recoveryCode
            const newPassword = request.body.newPassword

            if (!recoveryCode) {
                throw new ValidationError([{field: 'recoveryCode', reason: 'validation.required'}])
            }

            if (!newPassword) {
                throw new ValidationError([{field: 'newPassword', reason: 'validation.required'}])
            }

            const userService = UserServiceFactory()
            const user: IUser = await userService.changeUserPasswordByCode(recoveryCode, newPassword)
            if (user) {
                const detail = `User ${user?.username} complete a password recovery .`;
                this.onUserEvent(request, 'passwordRecoveryCompleted', user?._id, detail, {id: user?._id?.toString(),username: user?.username,})
                return reply.send({message: 'action.success'})
            } else {
                reply.statusCode = 400
                return reply.send({message: 'action.failure'})
            }

        } catch (e) {
            return this.replyError(e, reply)
        }
    }


    async changeMyPassword(request, reply) {
        try {
            if (!request.authUser) {
                throw new UnauthorizedError()
            }
            const userId = request.authUser.id
            const currentPassword = request.body.currentPassword
            const newPassword = request.body.newPassword
            const userService = UserServiceFactory()
            const user = await userService.changeOwnPassword(userId, currentPassword, newPassword)
            const detail = `User ${user?.username} changed his password.`;
            this.onUserEvent(request, 'changeMyPassword', user?._id, detail)
            return {message: 'Password updated successfully'}
        } catch (e) {
            return this.replyError(e, reply)
        }
    }

    async changePassword(request, reply) {
        try {
            request.rbac.assertPermission(UserPermissions.ChangePassword)
            const userId = request.params.id
            if (!userId) {
                throw new UnauthorizedError()
            }
            const newPassword = request.body.newPassword
            const userService = UserServiceFactory()
            const preUser = await userService.findById(userId)
            assertUserInSessionTenant(preUser, request.rbac)
            assertManageableRole(preUser?.role, request.rbac)
            const user = await userService.changeUserPassword(userId, newPassword)
            const detail = `User ${request.rbac.username} changed password for user ${user.username}.`;
            this.onUserEvent(request, 'changePassword', user?._id, detail)
            return {message: 'Password updated successfully'}
        } catch (e) {
            return this.replyError(e, reply)
        }
    }


    async updateAvatar(request, reply) {
        try {
            request.rbac.assertAuthenticated()
            const userId = request.rbac.userId

            const data = await request.file(multipartUploadOptions())

            const file = {
                filename: data.filename,
                fileStream: data.file,
                mimetype: data.mimetype
            }

            const storedFile = await StoreManager.saveFile(file, avatarDir())
            const urlFile = avatarUrl(storedFile.filename)

            //Save into DB
            const userService = UserServiceFactory()
            const user = await userService.changeAvatar(userId, urlFile)

            const detail = `User ${request.rbac.username} changed avatar.`
            this.onUserEvent(request, 'changeAvatar', user?._id, detail)

            return {
                filename: storedFile.filename,
                size: storedFile.size,
                mimetype: storedFile.mimetype,
                url: urlFile,
            }
        } catch (e) {
            return this.replyError(e, reply)
        }

    }

    async getAvatar(request, reply) {
        try {
            const filename = request.params.filename
            return reply.sendFile(filename, avatarDir())
        } catch (e) {
            return this.replyError(e, reply)
        }

    }


}

export default UserController;
export {
    UserController
}
