import {AbstractService} from '@drax/crud-back';
import {TenantServiceFactory} from '@drax/identity-back';
import type {IDraxFieldFilter} from '@drax/crud-share';
import {NotFoundError, ValidationError} from '@drax/common-back';
import type {DynamicEntityInput, DynamicField} from '@drax/dynamic-share';
import type {StoredDynamicEntity} from '../interfaces/DynamicEntityRepository.js';
import type {DynamicEntityMongoRepository} from '../repository/mongo/DynamicEntityMongoRepository.js';
import {DynamicEntityInputSchema, DynamicEntityUpdateSchema, PublishDynamicEntitySchema} from '../schemas/DynamicEntitySchema.js';
import {parseDynamicSchema} from '../schemas/parseDynamicSchema.js';
import {DynamicEntityConflict} from './DynamicEntityConflict.js';

function assertCompatible(previous: DynamicField[], next: DynamicField[]) {
    for (const field of previous) {
        const updated = next.find(candidate => candidate.name === field.name);
        if (
            !updated || updated.type !== field.type ||
            (!field.required && updated.required) ||
            (updated.min ?? -Infinity) > (field.min ?? -Infinity) ||
            (updated.max ?? Infinity) < (field.max ?? Infinity) ||
            (updated.minLength ?? 0) > (field.minLength ?? 0) ||
            (updated.maxLength ?? Infinity) < (field.maxLength ?? Infinity) ||
            field.options?.some(option => !updated.options?.includes(option))
        ) {
            throw new DynamicEntityConflict(`Field ${field.name} requires a data migration.`);
        }
        if (field.fields) assertCompatible(field.fields, updated.fields ?? []);
    }
    if (next.some(field => field.required && !previous.some(existing => existing.name === field.name))) {
        throw new DynamicEntityConflict('New fields must be optional.');
    }
}

export class DynamicEntityService extends AbstractService<StoredDynamicEntity, DynamicEntityInput, DynamicEntityInput> {
    constructor(private repository: DynamicEntityMongoRepository) {
        super(repository);
    }

    async validateInputCreate(data: DynamicEntityInput) {
        const input = parseDynamicSchema(DynamicEntityInputSchema, data);
        if (input.tenant && !await TenantServiceFactory().findById(input.tenant)) {
            throw new ValidationError([{field: 'tenant', reason: 'validation.dynamic_tenant'}]);
        }
        return input;
    }

    async tenantOptions() {
        const tenants = await TenantServiceFactory().fetchAll();
        return tenants.map(({_id, name}) => ({_id: String(_id), name}));
    }

    findByIds(ids: string[], filters: IDraxFieldFilter[] = []) {
        return this.repository.findByIds(ids, filters);
    }

    private async current(id: string) {
        const item = await this.repository.findById(id);
        if (!item) throw new NotFoundError();
        return item;
    }

    async findById(id: string) {
        return this.current(id);
    }

    async update(id: string, input: DynamicEntityInput) {
        return this.updateDefinition(await this.current(id), input);
    }

    async updatePartial(id: string, input: Partial<DynamicEntityInput>) {
        const current = await this.current(id);
        const {identifier, label, collection, fields} = current;
        const changes = parseDynamicSchema(DynamicEntityUpdateSchema.partial(), input);
        return this.updateDefinition(current, {identifier, label, collection, fields, ...changes});
    }

    private async updateDefinition(current: StoredDynamicEntity, input: DynamicEntityInput) {
        const data = parseDynamicSchema(DynamicEntityUpdateSchema, input);
        if (current.provisioning) throw new DynamicEntityConflict('Retry publication before editing.');
        if (current.status !== 'draft') {
            if (data.identifier !== current.identifier || data.collection !== current.collection) {
                throw new DynamicEntityConflict('The identifier and collection are fixed after publication.');
            }
            assertCompatible(current.fields, data.fields);
        }
        return this.repository.change(current, {
            $set: data,
            ...(data.collection === undefined && {$unset: {collection: 1}}),
        });
    }

    async delete(id: string) {
        const current = await this.current(id);
        if (current.status !== 'draft' || current.provisioning) {
            throw new DynamicEntityConflict('Only drafts without a pending publication can be deleted.');
        }
        return this.repository.removeDraft(current);
    }

    async publish(id: string) {
        let current = await this.current(id);
        if (current.status === 'published') return current;
        const {identifier, label, collection, fields} = current;
        parseDynamicSchema(PublishDynamicEntitySchema, {identifier, label, collection, fields});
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
            const latest = await this.current(id);
            if (error instanceof DynamicEntityConflict && latest.status === 'published') return latest;
            throw error;
        }
    }

    async archive(id: string) {
        const current = await this.current(id);
        if (current.status === 'archived') return current;
        if (current.status !== 'published') throw new DynamicEntityConflict('Only published entities can be archived.');
        return this.repository.change(current, {$set: {status: 'archived'}});
    }

    async published(identifier: string, tenant: string) {
        const entity = await this.repository.published(identifier, tenant);
        if (!entity) throw new NotFoundError();
        return entity;
    }

    catalog(tenant: string) {
        return this.repository.catalog(tenant);
    }
}
