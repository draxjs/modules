import {AbstractFastifyController} from '@drax/crud-back';
import type {CustomRequest} from '@drax/crud-back';
import type {FastifyReply} from 'fastify';
import type {DynamicEntityInput} from '@drax/dynamic-share';
import {DynamicEntityServiceFactory} from '../factory/services/DynamicEntityServiceFactory.js';
import type {StoredDynamicEntity} from '../interfaces/DynamicEntityRepository.js';
import {DynamicEntityPermissions} from '../permissions/DynamicEntityPermissions.js';

export class DynamicEntityController extends AbstractFastifyController<StoredDynamicEntity, DynamicEntityInput, DynamicEntityInput> {
    constructor(private definitions = DynamicEntityServiceFactory.instance) {
        super(definitions, DynamicEntityPermissions);
    }

    async transition(action: 'publish' | 'archive', request: CustomRequest, reply: FastifyReply) {
        try {
            this.assertUpdatePermission(request);
            return await this.definitions[action](request.params.id);
        } catch (error) {
            this.handleError(error, reply);
        }
    }
}
