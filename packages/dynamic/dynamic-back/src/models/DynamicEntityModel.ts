import {mongoose} from '@drax/common-back';
import type {PaginateModel} from 'mongoose';
import paginate from 'mongoose-paginate-v2';
import type {StoredDynamicEntity} from '../interfaces/DynamicEntityRepository.js';

const schema = new mongoose.Schema<StoredDynamicEntity>({
    identifier: {type: String, required: true, unique: true},
    label: {type: String, required: true},
    collection: {type: String, unique: true, sparse: true},
    tenant: {type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: false, index: true},
    fields: {type: mongoose.Schema.Types.Mixed, required: true},
    status: {type: String, enum: ['draft', 'published', 'archived'], default: 'draft', index: true},
    revision: {type: Number, default: 0},
    legacySource: Boolean,
    provisioning: Boolean,
}, {timestamps: true, versionKey: false, autoCreate: false, autoIndex: false, suppressReservedKeysWarning: true});
schema.virtual('tenantDetails', {
    ref: 'Tenant',
    localField: 'tenant',
    foreignField: '_id',
    justOne: true,
});
schema.plugin(paginate);

export const DynamicEntityModel = mongoose.model<StoredDynamicEntity, PaginateModel<StoredDynamicEntity>>(
    'DynamicEntity', schema, 'DynamicEntity',
);
