import {AbstractService} from '@drax/crud-back';
import {dynamicRecordSchema} from '@drax/dynamic-share';
import type {DynamicEntityRecord, DynamicEntityRecordInput, DynamicField} from '@drax/dynamic-share';
import type {DynamicEntityRecordMongoRepository} from '../repository/mongo/DynamicEntityRecordMongoRepository.js';
import {parseDynamicSchema} from '../schemas/parseDynamicSchema.js';

export class DynamicEntityRecordService extends AbstractService<DynamicEntityRecord, DynamicEntityRecordInput, DynamicEntityRecordInput> {
    private schemas;

    constructor(repository: DynamicEntityRecordMongoRepository, fields: DynamicField[]) {
        super(repository);
        this.schemas = {
            create: dynamicRecordSchema(fields, true),
            update: dynamicRecordSchema(fields),
            partial: dynamicRecordSchema(fields, false, true),
        };
    }

    async validateInputCreate(data: DynamicEntityRecordInput) {
        return parseDynamicSchema<DynamicEntityRecordInput>(this.schemas.create, data);
    }

    async validateInputUpdate(data: DynamicEntityRecordInput) {
        return parseDynamicSchema<DynamicEntityRecordInput>(this.schemas.update, data);
    }

    async validateInputUpdatePartial(data: DynamicEntityRecordInput) {
        return parseDynamicSchema<DynamicEntityRecordInput>(this.schemas.partial, data);
    }
}
