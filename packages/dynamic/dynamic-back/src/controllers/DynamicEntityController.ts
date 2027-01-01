import {ForbiddenError, NotFoundError, ValidationError} from '@drax/common-back';
import {TenantPermissions} from '@drax/identity-back';
import type {IDraxFieldFilter} from '@drax/crud-share';
import {AbstractFastifyController} from '@drax/crud-back';
import type {CustomRequest} from '@drax/crud-back';
import type {FastifyReply} from 'fastify';
import type {DynamicEntityInput} from '@drax/dynamic-share';
import {DynamicEntityServiceFactory} from '../factory/services/DynamicEntityServiceFactory.js';
import type {StoredDynamicEntity} from '../interfaces/DynamicEntityRepository.js';
import {DynamicEntityPermissions} from '../permissions/DynamicEntityPermissions.js';

export class DynamicEntityController extends AbstractFastifyController<StoredDynamicEntity, DynamicEntityInput, DynamicEntityInput> {
    constructor(private definitions = DynamicEntityServiceFactory.instance) {
        super(definitions, DynamicEntityPermissions);
        this.tenantField = 'tenant';
        this.tenantSetter = true;
        this.tenantFilter = true;
        this.tenantAssert = true;
    }

    protected assertTenant(item: StoredDynamicEntity, rbac: CustomRequest['rbac']) {
        super.assertTenant(item, rbac);
        if (rbac.hasTenant && !item.tenant) throw new NotFoundError();
    }

    private assertCreateGlobal(request: CustomRequest) {
        if (!request.rbac.hasPermission(DynamicEntityPermissions.CreateGlobal)) {
            throw new ValidationError([{field: 'tenant', reason: 'validation.required'}]);
        }
    }

    async preCreate(request: CustomRequest, payload: DynamicEntityInput) {
        if (payload?.tenant == null) {
            this.assertCreateGlobal(request);
        } else if (!request.rbac.hasTenant) {
            request.rbac.assertPermission(TenantPermissions.Manage);
        }
        return payload;
    }

    async tenantOptions(request: CustomRequest, reply: FastifyReply) {
        try {
            request.rbac.assertOrPermissions([DynamicEntityPermissions.Create, DynamicEntityPermissions.Update]);
            request.rbac.assertPermission(TenantPermissions.Manage);
            if (request.rbac.hasTenant) throw new ForbiddenError();
            return await this.definitions.tenantOptions();
        } catch (error) {
            return this.replyError(error, reply);
        }
    }

    async findByIds(request: CustomRequest, reply: FastifyReply) {
        try {
            this.assertReadPermission(request);
            const filters: IDraxFieldFilter[] = [];
            this.applyTenantFilter(filters, request.rbac);
            const items = await this.definitions.findByIds(request.params.ids.split(','), filters);
            if (!items.length) throw new NotFoundError();
            return await this.postReadItems(request, items);
        } catch (error) {
            return this.replyError(error, reply);
        }
    }

    async update(request: CustomRequest, reply: FastifyReply) {
        try {
            this.assertUpdatePermission(request);
            const {id} = request.params;
            const before = await this.definitions.findById(id);
            this.assertTenant(before, request.rbac);
            const payload = request.body as DynamicEntityInput;
            if (payload?.tenant !== undefined) {
                if (request.rbac.hasTenant) throw new ForbiddenError();
                request.rbac.assertPermission(TenantPermissions.Manage);
                if (before.tenant && payload.tenant === null) this.assertCreateGlobal(request);
            }
            const item = await this.definitions.update(id, payload, request.rbac.tenantId);
            this.onUpdated(request, before, item);
            return this.postUpdate(request, item);
        } catch (error) {
            return this.replyError(error, reply);
        }
    }

    async delete(request: CustomRequest, reply: FastifyReply) {
        try {
            this.assertDeletePermission(request);
            const {id} = request.params;
            const item = await this.definitions.findById(id);
            this.assertTenant(item, request.rbac);
            await this.definitions.delete(id, request.rbac.tenantId);
            this.onDeleted(request, item);
            return reply.send({id, deleted: true, deletedAt: new Date(), message: 'Item deleted successfully'});
        } catch (error) {
            return this.replyError(error, reply);
        }
    }

    async hasRecords(request: CustomRequest, reply: FastifyReply) {
        try {
            this.assertUpdatePermission(request);
            const entity = await this.definitions.findById(request.params.id);
            this.assertTenant(entity, request.rbac);
            return {hasRecords: await this.definitions.hasRecords(entity)};
        } catch (error) {
            return this.replyError(error, reply);
        }
    }

    async transition(action: 'publish' | 'archive', request: CustomRequest, reply: FastifyReply) {
        try {
            this.assertUpdatePermission(request);
            const before = await this.definitions.findById(request.params.id);
            this.assertTenant(before, request.rbac);
            const item = await this.definitions[action](request.params.id, request.rbac.tenantId);
            if (item.status !== before.status) this.onUpdated(request, before, item);
            return item;
        } catch (error) {
            return this.replyError(error, reply);
        }
    }
}
