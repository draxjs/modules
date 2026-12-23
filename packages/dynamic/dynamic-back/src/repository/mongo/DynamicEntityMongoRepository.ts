import {createHash} from 'node:crypto';
import {AbstractMongoRepository} from '@drax/crud-back';
import {mongoose, ValidationError} from '@drax/common-back';
import {dynamicFieldPaths, dynamicFieldTypes} from '@drax/dynamic-share';
import type {DynamicEntityInput} from '@drax/dynamic-share';
import {DynamicEntityModel} from '../../models/DynamicEntityModel.js';
import type {StoredDynamicEntity} from '../../interfaces/DynamicEntityRepository.js';
import {DynamicEntityConflict} from '../../services/DynamicEntityConflict.js';

function definitionWriteError(error: {code?: number; keyPattern?: Record<string, unknown>}): never {
    if (error.code !== 11000) throw error;
    if (error.keyPattern?.collection) {
        throw new DynamicEntityConflict('The collection is already assigned.', {field: 'collection', reason: 'validation.unique'});
    }
    throw new ValidationError([{field: error.keyPattern?.label ? 'label' : 'identifier', reason: 'validation.unique'}]);
}

export class DynamicEntityMongoRepository extends AbstractMongoRepository<StoredDynamicEntity, DynamicEntityInput, DynamicEntityInput> {
    protected _model = DynamicEntityModel;
    protected _populateFields = [{path: 'tenantDetails', select: 'name'}];
    protected _searchFields = ['identifier', 'label'];
    private tenantScopeIndex?: Promise<string>;
    private indexes?: Promise<void>;

    ensureIndexes() {
        return this.indexes ??= this.ensureDefinitionIndexes().catch(error => {
            this.indexes = undefined;
            throw error;
        });
    }

    private async ensureDefinitionIndexes() {
        await this._model.createIndexes();
        const collection = this._model.collection;
        const legacy = (await collection.indexes()).find(index =>
            index.name === 'identifier_1' && index.unique && Object.keys(index.key).length === 1 && index.key.identifier === 1);
        if (legacy) {
            await collection.dropIndex(legacy.name).catch(error => {
                if (error.code !== 27) throw error;
            });
        }
    }

    async reserveTenantSlug(tenantId: string, base: string) {
        const scopes = this._model.db.db.collection<{_id: mongoose.Types.ObjectId; slug: string}>('DynamicTenantScope');
        await (this.tenantScopeIndex ??= scopes.createIndex({slug: 1}, {unique: true}).catch(error => {
            this.tenantScopeIndex = undefined;
            throw error;
        }));
        const id = new mongoose.Types.ObjectId(tenantId);
        const suffix = createHash('sha256').update(tenantId).digest('hex').slice(0, 40);
        const fallback = `${base.slice(0, 20).replace(/-+$/, '')}-${suffix}`;
        for (const slug of base === 'global' ? [fallback] : [base, fallback]) {
            try {
                const scope = await scopes.findOneAndUpdate({_id: id}, {$setOnInsert: {slug}}, {
                    upsert: true, returnDocument: 'after',
                });
                return scope.slug;
            } catch (error) {
                if (error.code !== 11000) throw error;
                const winner = await scopes.findOne({_id: id});
                if (winner) return winner.slug;
            }
        }
        throw new DynamicEntityConflict('The tenant scope could not be reserved.');
    }

    async create(data: DynamicEntityInput) {
        await this.ensureIndexes();
        return this._model.create(data).catch(definitionWriteError);
    }

    async change(current: StoredDynamicEntity, update: Record<string, unknown>) {
        await this.ensureIndexes();
        const item = await this._model.findOneAndUpdate(
            {_id: current._id, revision: current.revision},
            {...update, $inc: {revision: 1}},
            {new: true},
        ).lean().exec().catch(definitionWriteError);
        if (!item) throw new DynamicEntityConflict('The definition changed. Reload it and retry.');
        return item as StoredDynamicEntity;
    }

    async removeDraft(current: StoredDynamicEntity) {
        const result = await this._model.deleteOne({_id: current._id, revision: current.revision}).exec();
        if (!result.deletedCount) throw new DynamicEntityConflict('The definition changed. Reload it and retry.');
        return true;
    }

    private publishedScope(tenant: string | null) {
        return {status: 'published', ...(tenant === null ? {tenant: null} : {$or: [{tenant}, {tenant: null}]})};
    }

    published(tenantSlug: string, identifier: string, tenant: string | null) {
        return this._model.findOne({tenantSlug, identifier, ...this.publishedScope(tenant)}).lean().exec();
    }

    async catalog(tenant: string | null) {
        return await this._model.find(this.publishedScope(tenant), {_id: 0, identifier: 1, label: 1, tenantSlug: 1})
            .sort({label: 1, identifier: 1, tenantSlug: 1}).lean().exec();
    }

    async hasRecords(entity: StoredDynamicEntity) {
        const collection = this._model.db.db.collection(entity.collection);
        return Boolean(await collection.findOne({}, {projection: {_id: 1}}));
    }

    private collectionValidator(entity: StoredDynamicEntity) {
        return {$jsonSchema: {
            bsonType: 'object',
            description: `DynamicEntity:${entity._id}`,
            required: ['tenant'],
            properties: {tenant: {bsonType: ['objectId', 'null']}},
        }};
    }

    private nullableCollections = new Map<string, Promise<void>>();

    enableNullTenant(entity: StoredDynamicEntity): Promise<void> {
        const key = String(entity._id);
        const cached = this.nullableCollections.get(key);
        if (cached) return cached;
        const upgrade = this.upgradeCollectionValidator(entity).catch(error => {
            this.nullableCollections.delete(key);
            throw error;
        });
        this.nullableCollections.set(key, upgrade);
        return upgrade;
    }

    private async upgradeCollectionValidator(entity: StoredDynamicEntity) {
        const db = this._model.db.db;
        const validator = this.collectionValidator(entity);
        const [existing] = await db.listCollections({name: entity.collection}, {nameOnly: false}).toArray();
        const schema = existing?.options?.validator?.$jsonSchema;
        if (existing?.type !== 'collection' || schema?.description !== validator.$jsonSchema.description) {
            throw new DynamicEntityConflict('The collection is already in use.');
        }
        if (schema.properties?.tenant?.bsonType === 'objectId') {
            await db.command({collMod: entity.collection, validator});
        }
    }

    async initializeCollection(entity: StoredDynamicEntity) {
        const db = this._model.db.db;
        try {
            await db.createCollection(entity.collection, {validator: this.collectionValidator(entity)});
        } catch (error) {
            if (error.code !== 48) throw error;
            await this.upgradeCollectionValidator(entity);
        }
        const indexes = dynamicFieldPaths(entity.fields).filter(([, field]) => field.unique || field.indexed).map(([path, field]) => {
            const storage = dynamicFieldTypes[field.type].storage;
            const type = storage === 'Boolean' ? 'bool' : storage.toLowerCase();
            return {
                key: {tenant: 1, [path]: 1} as const,
                name: (field.unique ? 'dynamic_unique_' : 'dynamic_index_') + createHash('sha256').update(path).digest('hex'),
                ...(field.unique && {unique: true, partialFilterExpression: {[path]: {$type: type}}}),
            };
        });
        await db.collection(entity.collection).createIndexes([{key: {tenant: 1, _id: 1}}, ...indexes]);
    }

    legacyDefinitions() {
        return this._model.db.db.collection('DynamicForm').find();
    }

    async isLegacyCopy(id: string) {
        return Boolean(await this._model.exists({_id: id, legacySource: true}));
    }

    async insertLegacy(id: string, data: DynamicEntityInput) {
        await this.ensureIndexes();
        return await this._model.create({_id: new mongoose.Types.ObjectId(id), legacySource: true, tenantSlug: 'global', ...data});
    }
}
