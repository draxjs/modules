import {AbstractMongoRepository} from '@drax/crud-back';
import {mongoose, ValidationError} from '@drax/common-back';
import type {DynamicEntityInput} from '@drax/dynamic-share';
import {DynamicEntityModel} from '../../models/DynamicEntityModel.js';
import type {StoredDynamicEntity} from '../../interfaces/DynamicEntityRepository.js';
import {DynamicEntityConflict} from '../../services/DynamicEntityConflict.js';

function definitionWriteError(error: {code?: number; keyPattern?: Record<string, unknown>}): never {
    if (error.code !== 11000) throw error;
    if (error.keyPattern?.collection) {
        throw new DynamicEntityConflict('The collection is already assigned.', {field: 'collection', reason: 'validation.unique'});
    }
    throw new ValidationError([{field: 'identifier', reason: 'validation.unique'}]);
}

export class DynamicEntityMongoRepository extends AbstractMongoRepository<StoredDynamicEntity, DynamicEntityInput, DynamicEntityInput> {
    protected _model = DynamicEntityModel;
    protected _populateFields = [{path: 'tenantDetails', select: 'name'}];
    protected _searchFields = ['identifier', 'label'];
    private indexes?: Promise<unknown>;

    ensureIndexes() {
        return this.indexes ??= this._model.createIndexes().catch(error => {
            this.indexes = undefined;
            throw error;
        });
    }

    async create(data: DynamicEntityInput) {
        await this.ensureIndexes();
        return this._model.create(data).catch(definitionWriteError);
    }

    async change(current: StoredDynamicEntity, update: Record<string, unknown>) {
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

    published(identifier: string, tenant: string | null) {
        return this._model.findOne({identifier, ...this.publishedScope(tenant)}).lean().exec();
    }

    async catalog(tenant: string | null) {
        return await this._model.find(this.publishedScope(tenant), {_id: 0, identifier: 1, label: 1})
            .sort({label: 1, identifier: 1}).lean().exec();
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
        await db.collection(entity.collection).createIndex({tenant: 1, _id: 1});
    }

    legacyDefinitions() {
        return this._model.db.db.collection('DynamicForm').find();
    }

    async isLegacyCopy(id: string) {
        return Boolean(await this._model.exists({_id: id, legacySource: true}));
    }

    async insertLegacy(id: string, data: DynamicEntityInput) {
        await this.ensureIndexes();
        return await this._model.create({_id: new mongoose.Types.ObjectId(id), legacySource: true, ...data});
    }
}
