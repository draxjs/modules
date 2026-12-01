import {ForbiddenError, NotFoundError} from '@drax/common-back';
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

    async preCreate(request: CustomRequest, payload: DynamicEntityInput) {
        if (payload?.tenant != null && !request.rbac.hasTenant) {
            request.rbac.assertPermission(TenantPermissions.Manage);
        }
        return payload;
    }

    async tenantOptions(request: CustomRequest, reply: FastifyReply) {
        try {
            this.assertCreatePermission(request);
            request.rbac.assertPermission(TenantPermissions.Manage);
            if (request.rbac.hasTenant) throw new ForbiddenError();
            return await this.definitions.tenantOptions();
        } catch (error) {
            this.handleError(error, reply);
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
            this.handleError(error, reply);
        }
    }

    async transition(action: 'publish' | 'archive', request: CustomRequest, reply: FastifyReply) {
        try {
            this.assertUpdatePermission(request);
            this.assertTenant(await this.definitions.findById(request.params.id), request.rbac);
            return await this.definitions[action](request.params.id);
        } catch (error) {
            this.handleError(error, reply);
        }
    }
}
