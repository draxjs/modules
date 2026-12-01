import {mongoose} from '@drax/common-back';
import {dynamicEntityApiPath} from '@drax/dynamic-share';
import {DynamicEntityRecordController} from '../../controllers/DynamicEntityRecordController.js';
import type {StoredDynamicEntity} from '../../interfaces/DynamicEntityRepository.js';
import {dynamicEntityRecordModel} from '../../models/DynamicEntityRecordModel.js';
import {DynamicEntityFileMongoRepository} from '../../repository/mongo/DynamicEntityFileMongoRepository.js';
import {DynamicEntityRecordMongoRepository} from '../../repository/mongo/DynamicEntityRecordMongoRepository.js';
import {DynamicRecordQuery} from '../../schemas/DynamicRecordQuery.js';
import {DynamicEntityRecordService} from '../../services/DynamicEntityRecordService.js';
import {DynamicEntityTransferService} from '../../services/DynamicEntityTransferService.js';

export class DynamicEntityRecordServiceFactory {
    static forRequest(entity: StoredDynamicEntity, tenantId: string | null) {
        const connection = mongoose.connection;
        const tenant = tenantId === null ? null : new mongoose.Types.ObjectId(tenantId);
        const query = new DynamicRecordQuery(entity.fields);
        const records = new DynamicEntityRecordMongoRepository(dynamicEntityRecordModel(connection, entity), tenant, query);
        const files = new DynamicEntityFileMongoRepository(connection, String(entity._id), tenant);
        const service = new DynamicEntityRecordService(records, entity.fields);
        const transfer = new DynamicEntityTransferService(records, files, service, query, entity.fields);
        return new DynamicEntityRecordController(service, transfer, files, `${dynamicEntityApiPath(entity.tenantSlug, entity.identifier)}/records`);
    }
}
