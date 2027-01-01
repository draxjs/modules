import {isDeepStrictEqual} from 'node:util';
import {AbstractService} from '@drax/crud-back';
import {TenantServiceFactory} from '@drax/identity-back';
import type {IDraxFieldFilter} from '@drax/crud-share';
import {NotFoundError, UnauthorizedError, ValidationError} from '@drax/common-back';
import {
    dynamicFieldPaths, dynamicGlobalScope, dynamicScopedCollectionPrefix, normalizeDynamicTenantName, resolveDynamicFieldDefault,
} from '@drax/dynamic-share';
import type {DynamicEntityInput, DynamicField} from '@drax/dynamic-share';
import type {StoredDynamicEntity} from '../interfaces/DynamicEntityRepository.js';
import type {DynamicEntityMongoRepository} from '../repository/mongo/DynamicEntityMongoRepository.js';
import {
    DynamicEntityInputSchema, DynamicPhysicalCollectionSchema, exceedsIndexLimit, parseDynamicEntitySchema, PublishDynamicEntitySchema,
} from '../schemas/DynamicEntitySchema.js';
import {DynamicEntityConflict} from './DynamicEntityConflict.js';

function fieldConstraints(field: DynamicField) {
    const {required, dateFormat, options, min, max, minLength, maxLength} = field;
    // A default that never applied can be corrected or removed.
    return {required, dateFormat, value: resolveDynamicFieldDefault(field), options, min, max, minLength, maxLength};
}

function assertCompatible(previous: DynamicField[], next: DynamicField[], state: 'archived' | 'empty' | 'populated') {
    const remaining = new Map(next.map(field => [field.name, field]));
    for (const field of previous) {
        const updated = remaining.get(field.name);
        if (
            !updated || updated.type !== field.type ||
            (state === 'populated' && !isDeepStrictEqual(fieldConstraints(field), fieldConstraints(updated))) ||
            (state === 'archived' && !field.required && updated.required) ||
            (updated.min ?? -Infinity) > (field.min ?? -Infinity) ||
            (updated.max ?? Infinity) < (field.max ?? Infinity) ||
            (updated.minLength ?? 0) > (field.minLength ?? 0) ||
            (updated.maxLength ?? Infinity) < (field.maxLength ?? Infinity) ||
            field.options?.some(option => !updated.options?.includes(option))
        ) {
            throw new DynamicEntityConflict(`Field ${field.name} requires a data migration.`);
        }
        remaining.delete(field.name);
        if (field.fields) assertCompatible(field.fields, updated.fields ?? [], state);
    }
    if (state === 'empty') return;
    for (const field of remaining.values()) {
        if (field.required) throw new DynamicEntityConflict('New fields must be optional.');
        if (state === 'populated' && field.fields) assertCompatible([], field.fields, state);
    }
}

export class DynamicEntityService extends AbstractService<StoredDynamicEntity, DynamicEntityInput, DynamicEntityInput> {
    constructor(private repository: DynamicEntityMongoRepository) {
        super(repository);
    }

    async validateInputCreate(data: DynamicEntityInput) {
        return this.prepareDefinition(data);
    }

    private async prepareDefinition(data: DynamicEntityInput, current?: StoredDynamicEntity) {
        const input = parseDynamicEntitySchema(DynamicEntityInputSchema, data);
        const tenant = input.tenant === undefined ? current?.tenant?.toString() ?? null : input.tenant;
        let tenantSlug: string = dynamicGlobalScope;
        if (tenant) {
            if (current?.tenant?.toString() === tenant) {
                tenantSlug = current.tenantSlug;
            } else {
                const owner = await TenantServiceFactory().findById(tenant);
                if (!owner) throw new ValidationError([{field: 'tenant', reason: 'validation.dynamic_tenant'}]);
                tenantSlug = await this.repository.reserveTenantSlug(tenant, normalizeDynamicTenantName(owner.name));
            }
        }

        const collectionSuffix = input.collection === current?.collection ? current?.collectionSuffix : input.collection;
        const collection = collectionSuffix === undefined ? undefined
            : current && current.status !== 'draft' && collectionSuffix === current.collectionSuffix
                ? current.collection
                : dynamicScopedCollectionPrefix(tenantSlug) + collectionSuffix;
        if (collection !== undefined && !DynamicPhysicalCollectionSchema.safeParse(collection).success) {
            throw new ValidationError([{field: 'collection', reason: 'validation.dynamic_collection'}]);
        }
        return {...input, tenant, tenantSlug, collection, collectionSuffix};
    }

    async tenantOptions() {
        const tenants = await TenantServiceFactory().fetchAll();
        return tenants.map(({_id, name}) => ({_id: String(_id), name}));
    }

    findByIds(ids: string[], filters: IDraxFieldFilter[] = []) {
        return this.repository.findByIds(ids, filters);
    }

    private async current(id: string, tenantId?: string) {
        const item = await this.repository.findById(id);
        if (!item || (tenantId && !item.tenant)) throw new NotFoundError();
        if (tenantId && String(item.tenant) !== tenantId) throw new UnauthorizedError();
        return item;
    }

    async findById(id: string) {
        return this.current(id);
    }

    hasRecords(entity: StoredDynamicEntity) {
        if (entity.status !== 'published') throw new NotFoundError();
        return this.repository.hasRecords(entity);
    }

    async update(id: string, input: DynamicEntityInput, tenantId?: string) {
        return this.updateDefinition(await this.current(id, tenantId), input);
    }

    async updatePartial(id: string, input: Partial<DynamicEntityInput>) {
        const current = await this.current(id);
        const {identifier, label, collection, fields} = current;
        const changes = parseDynamicEntitySchema(DynamicEntityInputSchema.partial(), input);
        return this.updateDefinition(current, {identifier, label, collection, fields, ...changes});
    }

    private async updateDefinition(current: StoredDynamicEntity, input: DynamicEntityInput) {
        const data = await this.prepareDefinition(input, current);
        if (current.provisioning) throw new DynamicEntityConflict('Retry publication before editing.');
        if (current.status !== 'draft') {
            if (data.identifier !== current.identifier || data.collection !== current.collection) {
                throw new DynamicEntityConflict('The identifier and collection are fixed after publication.');
            }
            const state = current.status === 'archived' ? 'archived' : await this.hasRecords(current) ? 'populated' : 'empty';
            assertCompatible(current.fields, data.fields, state);
            const indexes = (fields: DynamicField[]) => dynamicFieldPaths(fields)
                .filter(([, field]) => field.unique || field.indexed)
                .map(([path, field]) => [path, Boolean(field.unique)].join(':')).sort();
            if (JSON.stringify(indexes(current.fields)) !== JSON.stringify(indexes(data.fields))) {
                throw new DynamicEntityConflict('Changing field indexes requires a data migration.');
            }
        }
        return this.repository.change(current, {
            $set: data,
            ...(data.collection === undefined && {$unset: {collection: 1, collectionSuffix: 1}}),
        });
    }

    async delete(id: string, tenantId?: string) {
        const current = await this.current(id, tenantId);
        if (current.status !== 'draft' || current.provisioning) {
            throw new DynamicEntityConflict('Only drafts without a pending publication can be deleted.');
        }
        return this.repository.removeDraft(current);
    }

    async publish(id: string, tenantId?: string) {
        let current = await this.current(id, tenantId);
        if (current.status === 'published') return current;
        const {identifier, label, collection, fields} = current;
        // No index was created for this draft, so it can be edited again.
        if (current.status === 'draft' && current.provisioning && exceedsIndexLimit(fields)) {
            await this.repository.change(current, {$unset: {provisioning: 1}});
        }
        parseDynamicEntitySchema(PublishDynamicEntitySchema, {identifier, label, collection, fields});
        await this.repository.ensureIndexes();
        if (current.status === 'draft' && !current.provisioning) {
            current = await this.repository.change(current, {$set: {provisioning: true}});
        }
        try {
            await this.repository.initializeCollection(current);
        } catch (error) {
            if (error instanceof DynamicEntityConflict && current.status === 'draft') {
                await this.repository.change(current, {$unset: {provisioning: 1}});
            }
            throw error;
        }
        try {
            return await this.repository.change(current, {$set: {status: 'published'}, $unset: {provisioning: 1}});
        } catch (error) {
            const latest = await this.current(id, tenantId);
            if (error instanceof DynamicEntityConflict && latest.status === 'published') return latest;
            throw error;
        }
    }

    async archive(id: string, tenantId?: string) {
        const current = await this.current(id, tenantId);
        if (current.status === 'archived') return current;
        if (current.status !== 'published') throw new DynamicEntityConflict('Only published entities can be archived.');
        return this.repository.change(current, {$set: {status: 'archived'}});
    }

    enableNullTenant(entity: StoredDynamicEntity) {
        return this.repository.enableNullTenant(entity);
    }

    async published(tenantSlug: string, identifier: string, tenant: string | null, options: {forInsert?: boolean} = {}) {
        const entity = await this.repository.published(tenantSlug, identifier, tenant);
        if (!entity) throw new NotFoundError();
        if (options.forInsert && tenant === null) await this.enableNullTenant(entity);
        return entity;
    }

    catalog(tenant: string | null) {
        return this.repository.catalog(tenant);
    }
}
