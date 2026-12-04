import {InvalidIdError, mongoose, NotFoundError, ValidationError} from '@drax/common-back';
import type {
    IDraxCrudRepository, IDraxFieldFilter, IDraxFindOptions, IDraxFindOneOptions,
    IDraxGroupByOptions, IDraxPaginateOptions,
} from '@drax/crud-share';
import {objectIdPattern} from '@drax/dynamic-share';
import type {DynamicEntityRecord, DynamicEntityRecordInput} from '@drax/dynamic-share';
import type {FilterQuery, Model} from 'mongoose';
import {DynamicRecordQuery} from '../../schemas/DynamicRecordQuery.js';

type RecordFilter = FilterQuery<DynamicEntityRecord>;

function recordWriteError(error: {code?: number; keyPattern?: Record<string, unknown>}): never {
    const field = error.code === 11000 && Object.keys(error.keyPattern ?? {}).find(key => key !== 'tenant' && key !== '_id');
    if (!field) throw error;
    throw new ValidationError([{field, reason: 'validation.dynamic_record_unique'}]);
}

export class DynamicEntityRecordMongoRepository
    implements IDraxCrudRepository<DynamicEntityRecord, DynamicEntityRecordInput, DynamicEntityRecordInput> {
    constructor(
        private model: Model<DynamicEntityRecord>,
        private tenant: mongoose.Types.ObjectId | null,
        private query: DynamicRecordQuery,
    ) {}

    private scope(...filters: RecordFilter[]): RecordFilter {
        return {$and: [{tenant: this.tenant}, ...filters]};
    }

    private id(value: string) {
        if (!objectIdPattern.test(value)) throw new InvalidIdError(value);
        return new mongoose.Types.ObjectId(value);
    }

    async create(data: DynamicEntityRecordInput) {
        const item = await this.model.create({...data, tenant: this.tenant}).catch(recordWriteError);
        return item.toObject();
    }

    async update(id: string, data: DynamicEntityRecordInput) {
        const item = await this.model.findOneAndUpdate(
            this.scope({_id: this.id(id)}), {$set: data}, {new: true},
        ).lean().exec().catch(recordWriteError);
        if (!item) throw new NotFoundError();
        return item;
    }

    updatePartial(id: string, data: DynamicEntityRecordInput) {
        return this.update(id, data);
    }

    async delete(id: string) {
        const result = await this.model.deleteOne(this.scope({_id: this.id(id)})).exec();
        if (!result.deletedCount) throw new NotFoundError();
        return true;
    }

    async deleteAll() {
        const result = await this.model.deleteMany(this.scope()).exec();
        return result.deletedCount;
    }

    async findById(id: string) {
        const item = await this.model.findOne(this.scope({_id: this.id(id)})).lean().exec();
        if (!item) throw new NotFoundError();
        return item;
    }

    findByIds(ids: string[], filters: IDraxFieldFilter[] = []) {
        return this.model.find(this.scope({_id: {$in: ids.map(id => this.id(id))}}, ...this.query.match(filters))).lean().exec();
    }

    private select({orderBy, order, filters, search, limit = 0}: IDraxFindOptions) {
        return this.model.find(this.scope(...this.query.match(filters, search)))
            .sort(this.query.sort(orderBy, order)).limit(Number(limit)).lean();
    }

    find(options: IDraxFindOptions) {
        return this.select(options).exec();
    }

    cursor(options: IDraxFindOptions) {
        return this.select(options).cursor();
    }

    async paginate({page = 1, limit = 10, orderBy, order, filters, search}: IDraxPaginateOptions) {
        page = Number(page);
        limit = Number(limit);
        const match = this.scope(...this.query.match(filters, search));
        const [items, total] = await Promise.all([
            this.model.find(match).sort(this.query.sort(orderBy, order)).skip((page - 1) * limit).limit(limit).lean().exec(),
            this.model.countDocuments(match).exec(),
        ]);
        return {items, total, page, limit};
    }

    async findOne({filters, search}: IDraxFindOneOptions) {
        const [item] = await this.find({filters, search, limit: 1});
        if (!item) throw new NotFoundError();
        return item;
    }

    findBy(field: string, value: unknown, limit: number, filters: IDraxFieldFilter[] = []) {
        return this.find({limit, filters: [...filters, {field, value, operator: 'eq'}]});
    }

    findOneBy(field: string, value: unknown, filters: IDraxFieldFilter[] = []) {
        return this.findOne({filters: [...filters, {field, value, operator: 'eq'}]});
    }

    search(search: string, limit: number, filters: IDraxFieldFilter[]) {
        return this.find({search, limit, filters});
    }

    fetchAll() {
        return this.find({});
    }

    async groupBy({fields = [], filters, dateFormat = 'day'}: IDraxGroupByOptions) {
        const {keys, totals} = this.query.group(fields, dateFormat);
        const groups = await this.model.aggregate([
            {$match: this.scope(...this.query.match(filters))},
            {$group: {_id: Object.keys(keys).length ? keys : null, count: {$sum: 1}, ...totals}},
            {$sort: {count: -1, _id: 1}},
        ]).exec();
        return groups.map(group => ({
            ...Object.fromEntries(fields.map((field, index) => [
                field, this.query.formatField(field, group[`field${index}`] ?? group._id?.[`field${index}`] ?? null),
            ])),
            count: group.count,
        }));
    }
}
