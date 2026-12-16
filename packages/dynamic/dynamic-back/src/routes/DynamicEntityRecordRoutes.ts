import type {FastifyInstance} from 'fastify';
import {dynamicEntityPath} from '@drax/dynamic-share';
import {DynamicEntityRecordController} from '../controllers/DynamicEntityRecordController.js';
import {catalogSchema, metadataSchema, recordSchemas} from '../schemas/DynamicEntityRecordSchemas.js';

export async function DynamicEntityRecordRoutes(fastify: FastifyInstance) {
    const controller = new DynamicEntityRecordController();
    const entity = dynamicEntityPath + '/:tenantSlug/:identifier';
    const records = entity + '/records';

    fastify.get(dynamicEntityPath + '/catalog', {schema: catalogSchema}, controller.catalog);
    fastify.get(entity + '/metadata', {schema: metadataSchema}, controller.metadata);
    fastify.get(records, {schema: recordSchemas.paginate.schema}, controller.paginate);
    fastify.post(records, {schema: recordSchemas.create.schema}, controller.create);
    fastify.get(records + '/:id', {schema: recordSchemas.findById.schema}, controller.findById);
    fastify.put(records + '/:id', {schema: recordSchemas.update.schema}, controller.update);
    fastify.patch(records + '/:id', {schema: recordSchemas.updatePartial.schema}, controller.updatePartial);
    fastify.delete(records + '/:id', {schema: recordSchemas.delete.schema}, controller.delete);
    fastify.get(records + '/ids/:ids', {schema: recordSchemas.findByIds.schema}, controller.findByIds);
    fastify.get(records + '/find', {schema: recordSchemas.find.schema}, controller.find);
    fastify.get(records + '/find-one', {schema: recordSchemas.findOne.schema}, controller.findOne);
    fastify.get(records + '/find-by/:field/:value', {schema: recordSchemas.findBy.schema}, controller.findBy);
    fastify.get(records + '/find-one-by/:field/:value', {schema: recordSchemas.findOneBy.schema}, controller.findOneBy);
    fastify.get(records + '/search', {schema: recordSchemas.search.schema}, controller.search);
    fastify.get(records + '/all', {schema: recordSchemas.all.schema}, controller.all);
    fastify.delete(records + '/all', {schema: recordSchemas.deleteAll.schema}, controller.deleteAll);
    fastify.get(records + '/group-by', {schema: recordSchemas.groupBy.schema}, controller.groupBy);
    fastify.get(records + '/export', {schema: recordSchemas.export.schema}, controller.export);
    fastify.post(records + '/import', {schema: recordSchemas.import.schema}, controller.import);
    fastify.get(records + '/files/:fileId', {schema: recordSchemas.download.schema}, controller.download);
}
