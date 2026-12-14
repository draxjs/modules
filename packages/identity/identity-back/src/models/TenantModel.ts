import {mongoose, MongooseSoftDelete} from '@drax/common-back';
import uniqueValidator from 'mongoose-unique-validator';
import mongoosePaginate from 'mongoose-paginate-v2'
import {ITenant} from '@drax/identity-share'
const Schema = mongoose.Schema
import {PaginateModel} from "mongoose";


const TenantMongoSchema = new Schema<ITenant>({
    name: {type: String, unique: true, required: true, index: true,},
    active: {type: Boolean, required: true, default: true},
    custom: {type: Object, unique: false, required: false, index: false,},
}, {timestamps: true, toJSON: {  virtuals: true}, toObject: { virtuals: true}});

// Lean queries skip Mongoose defaults, including for tenants populated during login.
TenantMongoSchema.post(['find', 'findOne'], function (result: ITenant | ITenant[] | null) {
    const projection = this.projection();
    if (!result || !this.mongooseOptions().lean || (projection && Object.keys(projection).length > 0)) return;
    for (const tenant of Array.isArray(result) ? result : [result]) {
        tenant.active ??= true;
    }
});


TenantMongoSchema.virtual("id").get(function () {
    return this._id.toString();
});

TenantMongoSchema.plugin(uniqueValidator, {message: 'validation.unique'});
TenantMongoSchema.plugin(MongooseSoftDelete);
TenantMongoSchema.plugin(mongoosePaginate);


TenantMongoSchema.set('toJSON', {getters: true, virtuals: true});

const TENANT_MODEL_NAME = 'Tenant';
const TENANT_COLLECTION_NAME = 'tenants';
const TenantModel = mongoose.models.Tenant as mongoose.Model<ITenant> & PaginateModel<ITenant> || mongoose.model<ITenant, PaginateModel<ITenant>>(TENANT_MODEL_NAME, TenantMongoSchema,TENANT_COLLECTION_NAME);

export {
    TenantMongoSchema,
    TenantModel
}

export default TenantModel

