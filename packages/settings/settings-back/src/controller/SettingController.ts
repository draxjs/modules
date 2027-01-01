import {SettingPermissions} from "../permissions/SettingPermissions.js";
import SettingService from "../services/SettingService.js";
import SettingServiceFactory from "../factory/SettingServiceFactory.js";
import {ForbiddenError, InvalidIdError, NotFoundError, UnauthorizedError, ValidationError} from "@drax/common-back";
import {CrudEventEmitter} from "@drax/crud-back";
import type {ISetting} from "@drax/settings-share";

const SENSITIVE_TYPES = ['password', 'secret']

class SettingController {

    protected service: SettingService

    constructor() {
        this.service = SettingServiceFactory()
    }

    //Devuelve reply: sin eso, Fastify responde dos veces si hay un hook onSend asincrónico
    protected handleError(e: unknown, reply: any) {
        console.error(e)
        if (e instanceof ValidationError) {
            return reply.status(e.statusCode).send({error: e.message, inputErrors: e.errors})
        } else if (
            e instanceof UnauthorizedError ||
            e instanceof ForbiddenError ||
            e instanceof NotFoundError ||
            e instanceof InvalidIdError
        ) {
            return reply.status(e.statusCode).send({error: e.message})
        }
        return reply.status(500).send({error: 'INTERNAL_SERVER_ERROR'})
    }

    //Permiso necesario para ver el setting, undefined si no requiere ninguno
    protected requiredPermission(setting: ISetting): string | undefined {
        if (setting.permission) {
            return setting.permission
        }
        //Un secreto sin permiso propio no se entrega a cualquier usuario autenticado
        if (SENSITIVE_TYPES.includes(setting.type) && setting.public !== true) {
            return SettingPermissions.Sensitive
        }
        return undefined
    }

    protected canView(setting: ISetting, request: any): boolean {
        const permission = this.requiredPermission(setting)
        if (!request.authUser) {
            return setting.public === true && !permission
        }
        return !permission || request.rbac.hasPermission(permission)
    }

    async fetchAll(request, reply) {
        try {
            const settings = await this.service.fetchAll()
            return settings.filter(setting => this.canView(setting, request))
        } catch (e) {
            return this.handleError(e, reply)
        }
    }

    async fetchGrouped(request, reply) {
        try {
            request.rbac.assertPermission(SettingPermissions.Manage)
            return await this.service.fetchGrouped()
        } catch (e) {
            return this.handleError(e, reply)
        }
    }

    async findByKey(request, reply) {
        try {
            const setting = await this.service.findByKey(request.params.key)

            if (!setting) {
                throw new NotFoundError()
            }

            if (!this.canView(setting, request)) {
                throw request.authUser ? new ForbiddenError() : new UnauthorizedError()
            }

            return setting
        } catch (e) {
            return this.handleError(e, reply)
        }
    }

    //El valor de un secreto no sale en el evento, solo si cambio
    protected emitUpdated(request: any, preItem: ISetting, postItem: ISetting) {
        const {rbac} = request
        const sensitive = SENSITIVE_TYPES.includes(postItem.type)
        const changed = JSON.stringify(preItem.value) !== JSON.stringify(postItem.value)
        const toEventItem = (setting: ISetting, mask: string) => ({
            _id: setting._id,
            key: setting.key,
            value: sensitive ? mask : setting.value,
        })
        CrudEventEmitter.getInstance().emitCrudEvent({
            action: 'updated',
            entity: 'Setting',
            resourceId: postItem._id.toString(),
            preItem: toEventItem(preItem, '***'),
            postItem: toEventItem(postItem, changed ? '*** (changed)' : '***'),
            detail: `User ${request.authUser.username} updated Setting ${postItem.key}.`,
            timestamp: new Date(),
            user: {
                id: rbac.userId,
                username: rbac.username,
                role: {id: rbac.roleId, name: rbac.roleName},
                tenant: {id: rbac.tenantId, name: rbac.tenantName},
                apiKey: {id: rbac.apiKeyId, name: rbac.apiKeyName},
                session: rbac.session,
            },
            ip: request.ip,
            userAgent: request.headers['user-agent'],
            requestId: request.id,
        })
    }

    async updateValue(request, reply) {
        try {
            request.rbac.assertPermission(SettingPermissions.Update)
            const {value} = request.body
            const updatedBy = `by ${request.authUser.username}`
            const preItem = await this.service.findById(request.params.id)
            const postItem = await this.service.updateValue(request.params.id, value, updatedBy)
            this.emitUpdated(request, preItem, postItem)
            return postItem
        } catch (e) {
            return this.handleError(e, reply)
        }
    }
}


export default SettingController;
export {SettingController}
