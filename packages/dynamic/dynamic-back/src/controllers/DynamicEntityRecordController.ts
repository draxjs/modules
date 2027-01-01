import {Readable} from 'node:stream';
import {StringDecoder} from 'node:string_decoder';
import {AbstractFastifyController} from '@drax/crud-back';
import type {CustomRequest} from '@drax/crud-back';
import {BadRequestError, CommonConfig, CommonController, DraxConfig, ForbiddenError, UnauthorizedError} from '@drax/common-back';
import {dynamicEntityApiPath, objectIdPattern} from '@drax/dynamic-share';
import type {z} from 'zod';
import type {DynamicEntityRecord, DynamicEntityRecordInput} from '@drax/dynamic-share';
import type {IDraxFieldFilter} from '@drax/crud-share';
import type {FastifyReply, FastifyRequest} from 'fastify';
import {DynamicEntityServiceFactory} from '../factory/services/DynamicEntityServiceFactory.js';
import {DynamicEntityRecordServiceFactory} from '../factory/services/DynamicEntityRecordServiceFactory.js';
import {entityParams, recordSchemas} from '../schemas/DynamicEntityRecordSchemas.js';
import type {DynamicEntityRecordService} from '../services/DynamicEntityRecordService.js';
import type {DynamicEntityTransferService} from '../services/DynamicEntityTransferService.js';
import {DynamicEntityRecordPermissions} from '../permissions/DynamicEntityRecordPermissions.js';

type DynamicRecordRequest = CustomRequest & {
    params: {tenantSlug: string; identifier: string; fileId?: string};
    query: {encoding?: 'json'};
};

interface UploadRequest extends FastifyRequest {
    isMultipart?(): boolean;
    file(options: {limits: {fileSize: number}}): Promise<{filename: string; toBuffer(): Promise<Buffer>} | undefined>;
}

async function* jsonText(stream: Readable) {
    const decoder = new StringDecoder('utf8');
    const escape = (text: string) => JSON.stringify(text).slice(1, -1);
    yield '{"content":"';
    try {
        for await (const bytes of stream) yield escape(decoder.write(bytes));
        yield escape(decoder.end()) + '"}';
    } finally {
        stream.destroy();
    }
}

const defaultImportSize = 10 * 1024 * 1024;
const {View, Create, Update, Delete, DeleteAll} = DynamicEntityRecordPermissions;

function parseRequest<T>(schema: z.ZodType<T>, value: unknown): T {
    const parsed = schema.safeParse(value);
    if (!parsed.success) throw new BadRequestError(parsed.error.issues.map(issue => issue.path.join('.') + ' ' + issue.message).join(', '));
    return parsed.data;
}

export class DynamicEntityRecordController extends CommonController {
    private definitions = DynamicEntityServiceFactory.instance;

    private authorize(request: FastifyRequest, permission: string | string[]) {
        const {rbac} = request;
        if (!rbac) throw new UnauthorizedError();
        rbac.assertAuthenticated();
        if (Array.isArray(permission)) rbac.assertOrPermissions(permission);
        else rbac.assertPermission(permission);
        const tenant = rbac.tenantId ?? null;
        if (tenant !== null && !objectIdPattern.test(tenant)) throw new ForbiddenError();
        return tenant;
    }

    catalog = async (request: FastifyRequest, reply: FastifyReply) => {
        try {
            const tenant = this.authorize(request, View);
            return await this.definitions.catalog(tenant);
        } catch (error) {
            return this.replyError(error, reply);
        }
    };

    metadata = async (request: FastifyRequest, reply: FastifyReply) => {
        try {
            const tenant = this.authorize(request, View);
            const key = parseRequest(entityParams, request.params);
            const {label, description, fields} = await this.definitions.published(key.tenantSlug, key.identifier, tenant);
            return {...key, label, description, fields, permissions: {
                view: true, create: request.rbac.hasPermission(Create),
                update: request.rbac.hasPermission(Update), delete: request.rbac.hasPermission(Delete),
                deleteAll: request.rbac.hasPermission(DeleteAll),
            }};
        } catch (error) {
            return this.replyError(error, reply);
        }
    };

    private record(action: keyof typeof recordSchemas, permission: string | string[]) {
        const {params, query} = recordSchemas[action];
        return async (request: FastifyRequest, reply: FastifyReply) => {
            try {
                const tenant = this.authorize(request, permission);
                const req = request as DynamicRecordRequest;
                const {tenantSlug, identifier} = parseRequest(params, req.params);
                if (query) Object.assign(req, {query: parseRequest(query, req.query)});
                const entity = await this.definitions.published(tenantSlug, identifier, tenant, {
                    forInsert: action === 'create' || action === 'import',
                });
                const {records, transfer} = DynamicEntityRecordServiceFactory.forRequest(entity, tenant);
                const basePath = dynamicEntityApiPath(entity.tenantSlug, entity.identifier) + '/records';
                const crud = new DynamicRecordCrudController(records, transfer, basePath, `${entity.tenantSlug}/${entity.identifier}`);
                return await crud[action](req, reply);
            } catch (error) {
                return this.replyError(error, reply);
            }
        };
    }

    paginate = this.record('paginate', View);
    create = this.record('create', Create);
    findById = this.record('findById', View);
    update = this.record('update', Update);
    updatePartial = this.record('updatePartial', Update);
    delete = this.record('delete', Delete);
    findByIds = this.record('findByIds', View);
    find = this.record('find', View);
    findOne = this.record('findOne', View);
    findBy = this.record('findBy', View);
    findOneBy = this.record('findOneBy', View);
    search = this.record('search', View);
    all = this.record('all', View);
    deleteAll = this.record('deleteAll', DeleteAll);
    groupBy = this.record('groupBy', View);
    export = this.record('export', View);
    import = this.record('import', Create);
    download = this.record('download', [View, Create]);
}

// The inherited CRUD handlers hold a service scoped to one entity and tenant.
class DynamicRecordCrudController extends AbstractFastifyController<DynamicEntityRecord, DynamicEntityRecordInput, DynamicEntityRecordInput> {
    constructor(
        private records: DynamicEntityRecordService,
        private transfer: DynamicEntityTransferService,
        private basePath: string,
        private entityKey: string,
    ) {
        super(records, DynamicEntityRecordPermissions, 'DynamicEntityRecord');
    }

    // Entity fields admit letters and symbols that Crud rejects. DynamicRecordQuery checks them against the definition.
    protected parseFilters(stringFilters: string): IDraxFieldFilter[] {
        if (!stringFilters) return [];
        const fields: string[] = [];
        const aliased = stringFilters.split('|').map((filter, index) => {
            const end = filter.indexOf(';');
            if (end < 1) throw new BadRequestError('Invalid filters format');
            fields.push(filter.slice(0, end));
            return index + filter.slice(end);
        }).join('|');
        return super.parseFilters(aliased).map(filter => ({...filter, field: fields[Number(filter.field)]}));
    }

    protected assertFieldName() {}

    all() {
        return this.records.fetchAll();
    }

    async deleteAll(request: CustomRequest) {
        // Exports hold copies of the records.
        await this.transfer.deleteFiles();
        const deletedCount = await this.records.deleteAll();
        if (deletedCount) {
            const requestData = this.extractRequestData(request);
            this.eventEmitter.emitCrudEvent({
                action: 'deletedAll', entity: this.entityName, preItem: null, postItem: null, timestamp: new Date(),
                detail: `User ${requestData.user.username} deleted all ${this.entityName} in ${this.entityKey} (${deletedCount}).`,
                ...requestData,
            });
        }
        return {deletedCount};
    }

    async export(request: CustomRequest) {
        const {format, headers, headersTranslate, separator, pretty, fileName, limit, order, orderBy, search, filters} = request.query;
        const result = await this.transfer.export({
            format: format as 'CSV' | 'JSON',
            headers: headers ? headers.split(',') : undefined,
            headersTranslate: headersTranslate ? headersTranslate.split(',') : undefined,
            separator, pretty: pretty === true, fileName, limit, order, orderBy, search, filters: this.parseFilters(filters),
        });
        const {id, ...response} = result;
        const body = {...response, url: `${this.basePath}/files/${id}`};
        await this.onExported(request, body);
        return body;
    }

    async import(request: CustomRequest) {
        const multipart = request as unknown as UploadRequest;
        let format = request.query.format;
        let content: string;
        if (multipart.isMultipart?.()) {
            const fileSize: number = DraxConfig.getOrLoad(CommonConfig.MaxUploadSize, 'number') ?? defaultImportSize;
            try {
                const upload = await multipart.file({limits: {fileSize}});
                if (!upload) throw new BadRequestError('Import file is required');
                format ??= upload.filename.split('.').pop()?.toUpperCase();
                content = (await upload.toBuffer()).toString('utf8');
            } catch (error) {
                if (error instanceof BadRequestError) throw error;
                if (error.code === 'FST_REQ_FILE_TOO_LARGE') {
                    throw new BadRequestError(`El archivo supera el máximo de ${Number((fileSize / 1024 / 1024).toFixed(2))} MB`);
                }
                throw new BadRequestError('Unable to read the import file');
            }
        } else if (Array.isArray(request.body)) {
            content = JSON.stringify(request.body);
            format ??= 'JSON';
        } else {
            throw new BadRequestError('Import file or JSON array is required');
        }
        if (format !== 'CSV' && format !== 'JSON') throw new BadRequestError('Invalid import format');
        const {id, ...response} = await this.transfer.import(content, format, request.query.separator,
            item => this.onCreated(request, item));
        return {...response, url: `${this.basePath}/files/${id}`};
    }

    async download(request: DynamicRecordRequest, reply: FastifyReply) {
        const allowed: ('export' | 'import')[] = [];
        if (request.rbac.hasPermission(View)) allowed.push('export');
        if (request.rbac.hasPermission(Create)) allowed.push('import');
        const {fileName, stream} = await this.transfer.download(request.params.fileId, allowed);
        reply.header('Cache-Control', 'private, no-store');
        if (request.query.encoding === 'json') {
            return reply.type('application/json').send(Readable.from(jsonText(stream)));
        }
        return reply.header('Content-Disposition', `attachment; filename="${fileName}"`)
            .type(fileName.endsWith('.csv') ? 'text/csv; charset=utf-8' : 'application/json')
            .send(stream);
    }
}
