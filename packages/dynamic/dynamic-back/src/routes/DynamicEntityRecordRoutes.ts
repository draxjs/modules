import {BadRequestError, CommonController, ForbiddenError, UnauthorizedError} from '@drax/common-back';
import {DeleteBodyResponseSchema, ExportBodyResponseSchema} from '@drax/crud-back';
import type {FastifyInstance, FastifyReply, FastifyRequest, HTTPMethods} from 'fastify';
import {z} from 'zod';
import {dynamicEntityPath, identifierPattern, objectIdPattern} from '@drax/dynamic-share';
import {DynamicEntityServiceFactory} from '../factory/services/DynamicEntityServiceFactory.js';
import {DynamicEntityRecordServiceFactory} from '../factory/services/DynamicEntityRecordServiceFactory.js';
import type {DynamicEntityRecordController, DynamicRecordRequest} from '../controllers/DynamicEntityRecordController.js';
import {DynamicEntityRecordPermissions} from '../permissions/DynamicEntityRecordPermissions.js';
import {DynamicEntitySchema} from '../schemas/DynamicEntitySchema.js';
import {dateIntervalSchema} from '../schemas/DynamicRecordQuery.js';

const object = z.looseObject({});
const list = z.array(object);
const identifier = z.string().max(64).regex(identifierPattern);
const tenantSlug = z.string().max(64).regex(identifierPattern);
const pagination = z.object({page: z.number().int(), limit: z.number().int(), total: z.number().int(), items: list});
const importResponse = z.object({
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
const byId = z.object({id: z.string().regex(objectIdPattern)});
const byIds = z.object({ids: z.string().max(25000).regex(/^[0-9a-f]{24}(,[0-9a-f]{24})*$/i)});
const byField = z.object({field: z.string().min(1).max(256), value: z.string().max(1000)});
const group = z.object({fields: z.string().min(1).max(1000), filters: find.shape.filters, dateFormat: dateIntervalSchema.optional()});
const separator = z.string().length(1).refine(value => !/["\r\n]/.test(value)).default(';');
const format = z.enum(['CSV', 'JSON']);
const exportQuery = find.extend({
    format: format.default('JSON'), separator,
    headers: z.string().max(8000).optional(), headersTranslate: z.string().max(8000).optional(),
    pretty: z.enum(['true', 'false']).transform(value => value === 'true').default(false),
    fileName: z.string().max(100).default('export'),
    limit: z.coerce.number().int().min(0).max(1000000).optional(),
});
const importQuery = z.object({format: format.optional(), separator});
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

function parseRequest<T>(schema: z.ZodType<T>, value: unknown): T {
    const parsed = schema.safeParse(value);
    if (!parsed.success) throw new BadRequestError(parsed.error.issues.map(issue => issue.path.join('.') + ' ' + issue.message).join(', '));
    return parsed.data;
}

function scope(request: FastifyRequest, permission?: string) {
    const req = request as DynamicRecordRequest;
    if (!req.rbac) throw new UnauthorizedError();
    req.rbac.assertAuthenticated();
    if (permission) req.rbac.assertPermission(permission);
    const tenant = req.rbac.tenantId ?? null;
    if (tenant !== null && !objectIdPattern.test(tenant)) throw new ForbiddenError();
    return {req, tenant};
}

interface RecordRoute {
    method: HTTPMethods;
    suffix: string;
    action: keyof DynamicEntityRecordController;
    permission?: string;
    params?: z.ZodObject;
    query?: z.ZodObject;
    body?: z.ZodType;
    response?: z.ZodType;
}

export async function DynamicEntityRecordRoutes(fastify: FastifyInstance) {
    const definitions = DynamicEntityServiceFactory.instance;
    const errors = new CommonController();
    const tags = ['DynamicEntityRecord'];
    const errorResponses = Object.fromEntries([400, 401, 403, 404, 422, 500].map(status => [status, json(errorSchema)]));
    const {View, Create, Update, Delete, DeleteAll} = DynamicEntityRecordPermissions;
    fastify.get(dynamicEntityPath + '/catalog', {schema: {tags, response: {...errorResponses, 200: json(z.array(catalogItem))}}},
        async (request, reply) => {
            try {
                const {tenant} = scope(request, View);
                return await definitions.catalog(tenant);
            } catch (error) {
                errors.handleError(error, reply);
            }
        });
    fastify.get(dynamicEntityPath + '/:tenantSlug/:identifier/metadata', {
        schema: {tags, params: json(z.object({tenantSlug, identifier})), response: {...errorResponses, 200: json(metadata)}},
    }, async (request, reply) => {
        try {
            const {req, tenant} = scope(request, View);
            const key = parseRequest(z.object({tenantSlug, identifier}), req.params);
            const {label, description, fields} = await definitions.published(key.tenantSlug, key.identifier, tenant);
            return {...key, label, description, fields, permissions: {
                view: true, create: req.rbac.hasPermission(Create),
                update: req.rbac.hasPermission(Update), delete: req.rbac.hasPermission(Delete),
                deleteAll: req.rbac.hasPermission(DeleteAll),
            }};
        } catch (error) {
            errors.handleError(error, reply);
        }
    });

    const routes: RecordRoute[] = [
        {method: 'GET', suffix: '', action: 'paginate', permission: View, query: page, response: pagination},
        {method: 'POST', suffix: '', action: 'create', permission: Create, body: object, response: object},
        {method: 'GET', suffix: '/:id', action: 'findById', permission: View, params: byId, response: object},
        {method: 'PUT', suffix: '/:id', action: 'update', permission: Update, params: byId, body: object, response: object},
        {method: 'PATCH', suffix: '/:id', action: 'updatePartial', permission: Update, params: byId, body: object, response: object},
        {method: 'DELETE', suffix: '/:id', action: 'delete', permission: Delete, params: byId, response: DeleteBodyResponseSchema},
        {method: 'GET', suffix: '/ids/:ids', action: 'findByIds', permission: View, params: byIds, response: list},
        {method: 'GET', suffix: '/find', action: 'find', permission: View, query: find, response: list},
        {method: 'GET', suffix: '/find-one', action: 'findOne', permission: View, query: find.pick({search: true, filters: true}), response: object},
        {method: 'GET', suffix: '/find-by/:field/:value', action: 'findBy', permission: View, params: byField, response: list},
        {method: 'GET', suffix: '/find-one-by/:field/:value', action: 'findOneBy', permission: View, params: byField, response: object},
        {method: 'GET', suffix: '/search', action: 'search', permission: View, query: find.pick({search: true}), response: list},
        {method: 'GET', suffix: '/all', action: 'all', permission: View, response: list},
        {method: 'DELETE', suffix: '/all', action: 'deleteAll', permission: DeleteAll, response: z.object({deletedCount: z.number().int().nonnegative()})},
        {method: 'GET', suffix: '/group-by', action: 'groupBy', permission: View, query: group, response: list},
        {method: 'GET', suffix: '/export', action: 'export', permission: View, query: exportQuery, response: ExportBodyResponseSchema},
        {method: 'POST', suffix: '/import', action: 'import', permission: Create, query: importQuery, response: importResponse},
        {method: 'GET', suffix: '/files/:fileId', action: 'download', params: z.object({fileId: z.string()}), query: downloadQuery},
    ];
    for (const route of routes) {
        const params = z.object({tenantSlug, identifier, ...route.params?.shape});
        fastify.route({
            method: route.method, url: `${dynamicEntityPath}/:tenantSlug/:identifier/records${route.suffix}`,
            schema: {
                tags, params: json(params),
                ...(route.query && {querystring: json(route.query)}),
                ...(route.body && {body: json(route.body)}),
                ...(route.action === 'import' && {body: {content: {
                    'application/json': {schema: json(list)},
                    'multipart/form-data': {schema: json(z.object({file: z.string().meta({format: 'binary'})}))},
                }}}),
                response: {
                    ...errorResponses,
                    ...(route.response && {200: json(route.response)}),
                    ...(route.action === 'download' && {200: {content: {
                        'text/csv': {schema: json(z.string())},
                        'application/json': {schema: json(z.union([list, z.object({content: z.string()})]))},
                    }}}),
                },
            },
            async handler(request, reply) {
                try {
                    const {req, tenant} = scope(request, route.permission);
                    const path = parseRequest(params, req.params);
                    if (route.query) Object.assign(req, {query: parseRequest(route.query, req.query)});
                    const entity = await definitions.published(path.tenantSlug, path.identifier, tenant);
                    if (tenant === null && (route.action === 'create' || route.action === 'import')) {
                        await definitions.enableNullTenant(entity);
                    }
                    const controller = DynamicEntityRecordServiceFactory.forRequest(entity, tenant);
                    const action = controller[route.action] as (request: DynamicRecordRequest, reply: FastifyReply) => unknown;
                    return await action.call(controller, req, reply);
                } catch (error) {
                    errors.handleError(error, reply);
                }
            },
        });
    }
}
