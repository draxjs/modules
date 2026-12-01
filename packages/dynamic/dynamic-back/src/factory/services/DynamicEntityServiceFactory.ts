import {DynamicEntityMongoRepository} from '../../repository/mongo/DynamicEntityMongoRepository.js';
import {DynamicEntityService} from '../../services/DynamicEntityService.js';

export class DynamicEntityServiceFactory {
    private static service?: DynamicEntityService;

    static get instance() {
        return this.service ??= new DynamicEntityService(new DynamicEntityMongoRepository());
    }
}
