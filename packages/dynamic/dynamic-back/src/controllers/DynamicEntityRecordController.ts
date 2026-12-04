import {Readable} from 'node:stream';
import {StringDecoder} from 'node:string_decoder';
import {AbstractFastifyController} from '@drax/crud-back';
import type {CustomRequest} from '@drax/crud-back';
import {BadRequestError, ForbiddenError} from '@drax/common-back';
import type {DynamicEntityRecord, DynamicEntityRecordInput} from '@drax/dynamic-share';
import type {FastifyReply, FastifyRequest} from 'fastify';
import type {DynamicEntityFileMongoRepository} from '../repository/mongo/DynamicEntityFileMongoRepository.js';
import type {DynamicEntityRecordService} from '../services/DynamicEntityRecordService.js';
import type {DynamicEntityTransferService} from '../services/DynamicEntityTransferService.js';
import {DynamicEntityRecordPermissions} from '../permissions/DynamicEntityRecordPermissions.js';

export type DynamicRecordRequest = CustomRequest & {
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

export class DynamicEntityRecordController extends AbstractFastifyController<DynamicEntityRecord, DynamicEntityRecordInput, DynamicEntityRecordInput> {
    constructor(
        private records: DynamicEntityRecordService,
        private transfer: DynamicEntityTransferService,
        private files: DynamicEntityFileMongoRepository,
        private basePath: string,
    ) {
        super(records, DynamicEntityRecordPermissions);
    }

    async all(request: CustomRequest, reply: FastifyReply) {
        try {
            this.assertReadPermission(request);
            return await this.records.fetchAll();
        } catch (error) {
            this.handleError(error, reply);
        }
    }

    async deleteAll() {
        const deletedCount = await this.records.deleteAll();
        return {deletedCount};
    }

    async export(request: CustomRequest, reply: FastifyReply) {
        try {
            this.assertReadPermission(request);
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
        } catch (error) {
            this.handleError(error, reply);
        }
    }

    async import(request: CustomRequest, reply: FastifyReply) {
        try {
            this.assertCreatePermission(request);
            const multipart = request as unknown as UploadRequest;
            let format = request.query.format;
            let content: string;
            if (multipart.isMultipart?.()) {
                try {
                    const upload = await multipart.file({limits: {fileSize: 10 * 1024 * 1024}});
                    if (!upload) throw new BadRequestError('Import file is required');
                    format ??= upload.filename.split('.').pop()?.toUpperCase();
                    content = (await upload.toBuffer()).toString('utf8');
                } catch {
                    throw new BadRequestError('Unable to read the import file');
                }
            } else if (Array.isArray(request.body)) {
                content = JSON.stringify(request.body);
                format ??= 'JSON';
            } else {
                throw new BadRequestError('Import file or JSON array is required');
            }
            if (format !== 'CSV' && format !== 'JSON') throw new BadRequestError('Invalid import format');
            const {id, ...response} = await this.transfer.import(content, format, request.query.separator);
            return {...response, url: `${this.basePath}/files/${id}`};
        } catch (error) {
            this.handleError(error, reply);
        }
    }

    async download(request: DynamicRecordRequest, reply: FastifyReply) {
        try {
            const allowed: ('export' | 'import')[] = [];
            if (request.rbac.hasPermission(DynamicEntityRecordPermissions.View)) allowed.push('export');
            if (request.rbac.hasPermission(DynamicEntityRecordPermissions.Create)) allowed.push('import');
            if (!allowed.length) throw new ForbiddenError();
            const {fileName, stream} = await this.files.read(request.params.fileId, allowed);
            reply.header('Cache-Control', 'private, no-store');
            if (request.query.encoding === 'json') {
                return reply.type('application/json').send(Readable.from(jsonText(stream)));
            }
            return reply.header('Content-Disposition', `attachment; filename="${fileName}"`)
                .type(fileName.endsWith('.csv') ? 'text/csv; charset=utf-8' : 'application/json')
                .send(stream);
        } catch (error) {
            this.handleError(error, reply);
        }
    }
}
