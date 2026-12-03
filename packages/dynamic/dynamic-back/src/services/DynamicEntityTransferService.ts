import {Readable} from 'node:stream';
import {format, parseString} from 'fast-csv';
import {BadRequestError, ValidationError} from '@drax/common-back';
import {dynamicFieldPaths, formatDynamicRecordDates} from '@drax/dynamic-share';
import type {DynamicEntityRecordInput, DynamicField} from '@drax/dynamic-share';
import type {IDraxFindOptions} from '@drax/crud-share';
import type {DynamicEntityRecordMongoRepository} from '../repository/mongo/DynamicEntityRecordMongoRepository.js';
import type {DynamicEntityFileMongoRepository} from '../repository/mongo/DynamicEntityFileMongoRepository.js';
import type {DynamicEntityRecordService} from './DynamicEntityRecordService.js';
import type {DynamicRecordQuery} from '../schemas/DynamicRecordQuery.js';

interface ExportOptions extends IDraxFindOptions {
    format: 'CSV' | 'JSON';
    headers?: string[];
    headersTranslate?: string[];
    separator: string;
    pretty?: boolean;
    fileName: string;
}

const systemFields = ['_id', 'tenant', 'createdAt', 'updatedAt'];
const cleanName = (name: string) => name.replace(/[^a-z0-9_.-]/gi, '_').slice(0, 100) || 'export';

function getValue(data: DynamicEntityRecordInput, path: string): unknown {
    return path.split('.').reduce<unknown>((value, key) =>
        value != null && Object.prototype.hasOwnProperty.call(value, key) ? (value as DynamicEntityRecordInput)[key] : undefined, data);
}

function setValue(data: DynamicEntityRecordInput, path: string, value: unknown) {
    const parts = path.split('.');
    const key = parts.pop();
    const target = parts.reduce((entry, part) =>
        (entry[part] ??= Object.create(null)) as DynamicEntityRecordInput, data);
    target[key] = value;
}

function csvValue(field: DynamicField, value: string): unknown {
    if (field.type === 'number') return value.trim() ? Number(value) : value;
    if (field.type === 'boolean') return value === 'true' ? true : value === 'false' ? false : value;
    if (field.type === 'object' || field.type === 'array.object') return JSON.parse(value);
    if (field.type.startsWith('array.')) {
        if (value.trimStart().startsWith('[')) return JSON.parse(value);
        const items = value.split(',').map(item => item.trim());
        return field.type === 'array.number' ? items.map(item => item === '' ? item : Number(item)) : items;
    }
    return value;
}

function csvCell(value: unknown) {
    if (value instanceof Date) return value.toISOString();
    if (value && typeof (value as {toHexString?: unknown}).toHexString === 'function') {
        return (value as {toHexString(): string}).toHexString();
    }
    if (value && typeof value === 'object') return JSON.stringify(value);
    return value == null ? '' : String(value);
}

export class DynamicEntityTransferService {
    private paths: Map<string, DynamicField>;

    constructor(
        private records: DynamicEntityRecordMongoRepository,
        private files: DynamicEntityFileMongoRepository,
        private service: DynamicEntityRecordService,
        private query: DynamicRecordQuery,
        private fields: DynamicField[],
    ) {
        this.paths = new Map(dynamicFieldPaths(fields));
    }

    async export(options: ExportOptions) {
        const start = Date.now();
        const columns = this.query.exportColumns(options.headers ?? []);
        const selected = columns.length ? columns : [...systemFields, ...[...this.paths.keys()].filter(path => !path.includes('.'))];
        const cursor = this.records.cursor(options);
        let rowCount = 0;
        const project = options.format === 'JSON' && columns.length === 0
            ? (row: DynamicEntityRecordInput) => formatDynamicRecordDates(this.fields, row)
            : (row: DynamicEntityRecordInput) => Object.fromEntries(selected.map(path => [path, this.query.formatField(path, getValue(row, path))]));
        const rows = async function* () {
            try {
                for await (const row of cursor) {
                    rowCount++;
                    yield project(row);
                }
            } finally {
                await cursor.close();
            }
        };
        const csvRows = async function* () {
            for await (const row of rows()) yield selected.map(path => csvCell(row[path]));
        };
        const jsonRows = async function* () {
            yield '[';
            let first = true;
            for await (const row of rows()) {
                const record = JSON.stringify(row, null, options.pretty ? 2 : undefined);
                yield (first ? '' : ',') + '\n' + record;
                first = false;
            }
            yield '\n]';
        };
        const fileName = cleanName(options.fileName) + '.' + options.format.toLowerCase();
        try {
            let id: string;
            if (options.format === 'CSV') {
                const headers = options.headersTranslate?.length ? options.headersTranslate : selected;
                if (headers.length !== selected.length) throw new BadRequestError('Invalid export headers');
                const csv = format({headers, writeHeaders: true, alwaysWriteHeaders: true, delimiter: options.separator});
                const source = Readable.from(csvRows());
                source.on('error', error => csv.destroy(error));
                try {
                    id = await this.files.write(fileName, 'export', source.pipe(csv));
                } finally {
                    source.destroy();
                }
            } else {
                id = await this.files.write(fileName, 'export', Readable.from(jsonRows()));
            }
            return {id, fileName, rowCount, time: Date.now() - start};
        } finally {
            await cursor.close();
        }
    }

    private async csv(content: string, separator: string): Promise<{headers: string[]; rows: string[][]}> {
        const rows: string[][] = await new Promise<string[][]>((resolve, reject) => {
            const result: string[][] = [];
            parseString(content, {delimiter: separator, ignoreEmpty: true})
                .on('data', row => result.push(row))
                .on('error', reject)
                .on('end', () => resolve(result));
        }).catch(() => { throw new BadRequestError('Invalid CSV document'); }) as string[][];
        const headers = (rows.shift() ?? []).map(header => header.trim());
        if (new Set(headers).size !== headers.length ||
            headers.some(path => !this.paths.has(path) && !systemFields.includes(path)) ||
            headers.some(path => headers.some(other => other.startsWith(path + '.')))) {
            throw new BadRequestError('Invalid or overlapping CSV columns');
        }
        return {headers, rows};
    }

    async import(content: string, kind: 'CSV' | 'JSON', separator: string) {
        const start = Date.now();
        const csv = kind === 'CSV' ? await this.csv(content, separator) : undefined;
        let rows: unknown[];
        try {
            rows = csv?.rows ?? this.service.parseImport({format: 'JSON', content});
        } catch {
            throw new BadRequestError('Expected a JSON array of records');
        }
        const results: {row: number; status: 'success' | 'error'; error?: string}[] = [];
        let successCount = 0;
        for (const [index, row] of rows.entries()) {
            try {
                let input: DynamicEntityRecordInput;
                if (csv) {
                    const cells = row as string[];
                    if (cells.length !== csv.headers.length) throw new BadRequestError('Unexpected number of columns');
                    input = Object.create(null);
                    csv.headers.forEach((path, column) => {
                        const field = this.paths.get(path);
                        const cell = cells[column];
                        if (field && cell !== '') setValue(input, path, csvValue(field, cell));
                    });
                } else {
                    input = row != null && typeof row === 'object' && !Array.isArray(row)
                        ? Object.fromEntries(Object.entries(row).filter(([key]) => !systemFields.includes(key)))
                        : row as DynamicEntityRecordInput;
                }
                await this.service.create(input);
                successCount++;
                results.push({row: index + 1, status: 'success'});
            } catch (error) {
                if (!(error instanceof ValidationError || error instanceof BadRequestError || error instanceof SyntaxError)) throw error;
                const message = error instanceof ValidationError
                    ? error.errors.map(({field, reason}) =>
                        `${field}: ${reason === 'validation.dynamic_record_unique' ? 'Duplicate value' : reason}`).join(', ')
                    : error.message;
                results.push({row: index + 1, status: 'error', error: message});
            }
        }
        const errorCount = rows.length - successCount;
        const fileName = 'import_report.' + kind.toLowerCase();
        const report = kind === 'CSV'
            ? Readable.from(results.map(result => [result.row, result.status, result.error ?? '']))
                .pipe(format({delimiter: separator, headers: ['row', 'status', 'error'], alwaysWriteHeaders: true}))
            : Readable.from([JSON.stringify(results, null, 2)]);
        const id = await this.files.write(fileName, 'import', report);
        return {
            id, fileName, rowCount: rows.length, successCount, errorCount, time: Date.now() - start,
            message: errorCount ? 'Import completed with errors' : 'Import successful',
        };
    }
}
