import {createHash} from 'node:crypto';
import {mongoose} from '@drax/common-back';
import {dynamicFieldTypes} from '@drax/dynamic-share';
import type {DynamicEntityRecord, DynamicField} from '@drax/dynamic-share';
import type {Connection, Model, SchemaDefinition} from 'mongoose';
import type {StoredDynamicEntity} from '../interfaces/DynamicEntityRepository.js';

function recordShape(fields: DynamicField[]): SchemaDefinition {
    return Object.fromEntries(fields.map(field => {
        const storage = dynamicFieldTypes[field.type].storage;
        const element = storage === 'Object'
            ? new mongoose.Schema(recordShape(field.fields ?? []), {_id: false, minimize: false, id: false})
            : storage;
        const array = field.type.startsWith('array.');
        return [field.name, {type: array ? [element] : element, ...(array && {default: undefined})}];
    }));
}

function storageFields(fields: DynamicField[]) {
    return [...fields].sort((a, b) => a.name.localeCompare(b.name)).map(field => [
        field.name,
        dynamicFieldTypes[field.type].storage,
        field.type.startsWith('array.'),
        field.fields && storageFields(field.fields),
    ]);
}

const models = new WeakMap<Connection, Map<string, string>>();

export function dynamicEntityRecordModel(connection: Connection, entity: StoredDynamicEntity): Model<DynamicEntityRecord> {
    const hash = createHash('sha256').update(JSON.stringify(storageFields(entity.fields))).digest('hex');
    const name = `DynamicRecord_${entity._id}_${hash}`;
    const cached = connection.models[name];
    if (cached) return cached;

    const schema = new mongoose.Schema({
        ...recordShape(entity.fields),
        tenant: {type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true},
    }, {timestamps: true, versionKey: false, id: false, minimize: false, autoCreate: false, autoIndex: false});
    schema.index({tenant: 1, _id: 1});

    const model = connection.model(name, schema, entity.collection);
    let active = models.get(connection);
    if (!active) models.set(connection, active = new Map());
    const previous = active.get(String(entity._id));
    if (previous) connection.deleteModel(previous);
    active.set(String(entity._id), name);
    return model as unknown as Model<DynamicEntityRecord>;
}
