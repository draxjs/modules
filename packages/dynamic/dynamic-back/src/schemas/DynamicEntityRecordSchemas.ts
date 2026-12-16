import {DeleteBodyResponseSchema, ExportBodyResponseSchema} from '@drax/crud-back';
import {identifierPattern, objectIdPattern} from '@drax/dynamic-share';
import {z} from 'zod';
import {DynamicEntitySchema} from './DynamicEntitySchema.js';
import {dateIntervalSchema} from './DynamicRecordQuery.js';

const object = z.looseObject({});
const list = z.array(object);
const identifier = z.string().max(64).regex(identifierPattern);
const tenantSlug = z.string().max(64).regex(identifierPattern);
export const entityParams = z.object({tenantSlug, identifier});
const pagination = z.object({page: z.number().int(), limit: z.number().int(), total: z.number().int(), items: list});
const importResponse = z.object({
    separator: z.string().nullable().optional(),
    headers: z.array(z.string()).optional(), unknownHeaders: z.array(z.string()).optional(),
    totalHeaders: z.number().optional(), identifiedHeaders: z.number().optional(),
    rowCount: z.number(), successCount: z.number(), errorCount: z.number(),
    time: z.number(), message: z.string(), url: z.string(), fileName: z.string(),
});
const catalogItem = z.object({identifier: z.string(), label: z.string(), tenantSlug: z.string()});
const metadata = catalogItem.extend({description: DynamicEntitySchema.shape.description, fields: list, permissions: z.object({
    view: z.boolean(), create: z.boolean(), update: z.boolean(), delete: z.boolean(), deleteAll: z.boolean(),
})});
const limit = z.coerce.number().int().min(1).max(10000);
const find = z.object({
    orderBy: z.string().max(256).optional(),
    order: z.enum(['asc', 'desc', 'false', 'true']).optional(),
    search: z.string().max(1000).optional(),
    filters: z.string().max(12000).optional(),
    limit: limit.optional(),
});
const page = find.extend({page: z.coerce.number().int().min(1).max(1000000).optional()});
const byId = entityParams.extend({id: z.string().regex(objectIdPattern)});
const byIds = entityParams.extend({ids: z.string().max(25000).regex(/^[0-9a-f]{24}(,[0-9a-f]{24})*$/i)});
const byField = entityParams.extend({field: z.string().min(1).max(256), value: z.string().max(1000)});
const group = z.object({fields: z.string().min(1).max(1000), filters: find.shape.filters, dateFormat: dateIntervalSchema.optional()});
const separator = z.string().length(1).refine(value => !/["\r\n]/.test(value));
const format = z.enum(['CSV', 'JSON']);
const exportQuery = find.extend({
    format: format.default('JSON'), separator: separator.default(';'),
    headers: z.string().max(8000).optional(), headersTranslate: z.string().max(8000).optional(),
    pretty: z.enum(['true', 'false']).transform(value => value === 'true').default(false),
    fileName: z.string().max(100).default('export'),
    limit: z.coerce.number().int().min(0).max(1000000).optional(),
});
const importQuery = z.object({format: format.optional(), separator: separator.optional()});
const downloadQuery = z.object({encoding: z.literal('json').optional()});
const errorSchema = z.object({
    statusCode: z.number(),
    error: z.string(),
    message: z.string(),
    i18nMessage: z.string(),
    inputErrors: z.array(z.object({field: z.string(), reason: z.string(), value: z.unknown().optional()})).optional(),
});

function json(schema: z.ZodType) {
    return z.toJSONSchema(schema, {target: 'openapi-3.0', io: 'input'});
}

const tags = ['DynamicEntityRecord'];
const errors = Object.fromEntries([400, 401, 403, 404, 422, 500].map(status => [status, json(errorSchema)]));
export const catalogSchema = {tags, response: {...errors, 200: json(z.array(catalogItem))}};
export const metadataSchema = {tags, params: json(entityParams), response: {...errors, 200: json(metadata)}};

interface RecordSchemaOptions {
    params?: typeof entityParams;
    query?: z.ZodObject;
    body?: z.ZodType | {content: object};
    response: z.ZodType | {content: object};
}

// Keep the runtime validators and the OpenAPI schemas based on the same definitions.
function recordSchema({params = entityParams, query, body, response}: RecordSchemaOptions) {
    return {
        params, query,
        schema: {
            tags, params: json(params),
            ...(query && {querystring: json(query)}),
            ...(body && {body: 'content' in body ? body : json(body)}),
            response: {...errors, 200: 'content' in response ? response : json(response)},
        },
    };
}

const uploadBody = {content: {
    'application/json': {schema: json(list)},
    'multipart/form-data': {schema: json(z.object({file: z.string().meta({format: 'binary'})}))},
}};
const downloadBody = {content: {
    'text/csv': {schema: json(z.string())},
    'application/json': {schema: json(z.union([list, z.object({content: z.string()})]))},
}};

export const recordSchemas = {
    paginate: recordSchema({query: page, response: pagination}),
    create: recordSchema({body: object, response: object}),
    findById: recordSchema({params: byId, response: object}),
    update: recordSchema({params: byId, body: object, response: object}),
    updatePartial: recordSchema({params: byId, body: object, response: object}),
    delete: recordSchema({params: byId, response: DeleteBodyResponseSchema}),
    findByIds: recordSchema({params: byIds, response: list}),
    find: recordSchema({query: find, response: list}),
    findOne: recordSchema({query: find.pick({search: true, filters: true}), response: object}),
    findBy: recordSchema({params: byField, response: list}),
    findOneBy: recordSchema({params: byField, response: object}),
    search: recordSchema({query: find.pick({search: true}), response: list}),
    all: recordSchema({response: list}),
    deleteAll: recordSchema({response: z.object({deletedCount: z.number().int().nonnegative()})}),
    groupBy: recordSchema({query: group, response: list}),
    export: recordSchema({query: exportQuery, response: ExportBodyResponseSchema}),
    import: recordSchema({query: importQuery, body: uploadBody, response: importResponse}),
    download: recordSchema({params: entityParams.extend({fileId: z.string()}), query: downloadQuery, response: downloadBody}),
};
