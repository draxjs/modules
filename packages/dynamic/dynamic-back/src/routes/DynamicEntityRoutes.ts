import {CrudSchemaBuilder} from '@drax/crud-back';
import type {CustomRequest} from '@drax/crud-back';
import type {FastifyInstance} from 'fastify';
import {z} from 'zod';
import {dynamicEntityPath} from '@drax/dynamic-share';
import {DynamicEntityController} from '../controllers/DynamicEntityController.js';
import {DynamicEntityInputSchema, DynamicEntitySchema} from '../schemas/DynamicEntitySchema.js';

export async function DynamicEntityRoutes(fastify: FastifyInstance) {
    const controller = new DynamicEntityController();
    const output = DynamicEntitySchema.extend({
        _id: z.string(),
        tenantSlug: z.string(),
        strictImportHeaders: z.boolean().default(true),
        tenant: DynamicEntityInputSchema.shape.tenant,
        tenantDetails: z.object({name: z.string()}).nullish(),
        status: z.enum(['draft', 'published', 'archived']),
        createdAt: z.iso.datetime(),
        updatedAt: z.iso.datetime(),
    });
    const builder = new CrudSchemaBuilder(output, DynamicEntitySchema, DynamicEntitySchema,
        'DynamicEntity', 'openapi-3.0', ['DynamicEntity']);
    const schemaOptions = {target: 'openapi-3.0', io: 'input'} as const;
    const createBody = z.toJSONSchema(DynamicEntityInputSchema, schemaOptions);
    const path = dynamicEntityPath;
    fastify.get(path, {schema: builder.paginateSchema}, (request, reply) => controller.paginate(request as CustomRequest, reply));
    fastify.get(path + '/find', {schema: builder.findSchema}, (request, reply) => controller.find(request as CustomRequest, reply));
    fastify.get(path + '/find-one', {schema: {tags: ['DynamicEntity'], querystring: builder.jsonFindQuerySchema, response: builder.findByIdSchema.response}},
        (request, reply) => controller.findOne(request as CustomRequest, reply));
    fastify.get(path + '/search', {schema: builder.searchSchema}, (request, reply) => controller.search(request as CustomRequest, reply));
    fastify.get(path + '/ids/:ids', {schema: builder.findByIdsSchema}, (request, reply) => controller.findByIds(request as CustomRequest, reply));
    fastify.get(path + '/tenants', {
        schema: {tags: ['DynamicEntity'], response: {200: z.toJSONSchema(z.array(z.object({_id: z.string(), name: z.string()})), schemaOptions)}},
    }, (request, reply) => controller.tenantOptions(request as CustomRequest, reply));
    fastify.get(path + '/:id/has-records', {
        schema: {tags: ['DynamicEntity'], params: builder.findByIdSchema.params, response: {200: z.toJSONSchema(z.object({hasRecords: z.boolean()}), schemaOptions)}},
    }, (request, reply) => controller.hasRecords(request as CustomRequest, reply));
    fastify.get(path + '/:id', {schema: builder.findByIdSchema}, (request, reply) => controller.findById(request as CustomRequest, reply));
    fastify.post(path, {schema: {...builder.createSchema, body: createBody}}, (request, reply) => controller.create(request as CustomRequest, reply));
    fastify.put(path + '/:id', {schema: {...builder.updateSchema, body: createBody}}, (request, reply) => controller.update(request as CustomRequest, reply));
    fastify.delete(path + '/:id', {schema: builder.deleteSchema}, (request, reply) => controller.delete(request as CustomRequest, reply));
    for (const action of ['publish', 'archive'] as const) {
        fastify.post(`${path}/:id/${action}`, {schema: builder.findByIdSchema},
            (request, reply) => controller.transition(action, request as CustomRequest, reply));
    }
}
