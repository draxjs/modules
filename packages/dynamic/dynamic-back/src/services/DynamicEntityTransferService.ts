import {Readable} from 'node:stream';
import {z} from 'zod';
import {format, parseString} from 'fast-csv';
import {BadRequestError, ValidationError} from '@drax/common-back';
import {dynamicFieldPaths, formatDynamicRecordDates} from '@drax/dynamic-share';
import type {DynamicEntityRecord, DynamicEntityRecordInput, DynamicField} from '@drax/dynamic-share';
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

const spanishError = z.locales.es().localeError;
const csvValidationError: z.core.$ZodErrorMap = issue =>
    issue.input === undefined ? 'Campo obligatorio' : spanishError(issue);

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

// Only the first non-empty record is relevant. Quoted punctuation belongs to the header.
function detectCsvSeparator(content: string): string | null {
    let quoted = false;
    for (const char of content.trimStart()) {
        if (char === '"') quoted = !quoted;
        if (quoted) continue;
        if (char === ',' || char === ';') return char;
        if (char === '\r' || char === '\n') break;
    }
    return null;
}

function importKey(name: string) {
    return name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

function createImportResolver(names: Iterable<string>, kind: 'CSV' | 'JSON', strict: boolean) {
    if (strict) return (keys: string[]) => keys;

    const fields = new Set(names);
    // A null entry requires an exact match to distinguish fields such as "opcion" and "opción".
    const byKey = new Map<string, string | null>();
    for (const field of fields) {
        const key = importKey(field);
        byKey.set(key, byKey.has(key) ? null : field);
    }

    return (keys: string[]) => {
        const assigned = new Map<string, string>();
        return keys.map(key => {
            if (systemFields.includes(key)) return key;
            const field = fields.has(key) ? key : byKey.get(importKey(key));
            if (field === null) {
                const source = kind === 'CSV' ? 'El encabezado' : 'La clave';
                throw new BadRequestError(`${source} «${key}» coincide con varios campos. Usá el nombre exacto del campo.`);
            }
            if (field === undefined) return key;
            const previous = assigned.get(field);
            if (previous !== undefined) {
                const source = kind === 'CSV' ? 'columnas' : 'claves';
                throw new BadRequestError(`Las ${source} «${previous}» y «${key}» apuntan al mismo campo «${field}».`);
            }
            assigned.set(field, key);
            return field;
        });
    };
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
        private strictImportHeaders = true,
    ) {
        this.paths = new Map(dynamicFieldPaths(fields));
    }

    download(id: string, allowed: ('export' | 'import')[]): Promise<{fileName: string; stream: Readable}> {
        return this.files.read(id, allowed);
    }

    deleteFiles() {
        return this.files.deleteAll();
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

    private async csv(content: string, separator?: string) {
        const detected = separator ?? detectCsvSeparator(content);
        const delimiter = detected ?? ';';
        const rows: string[][] = await new Promise<string[][]>((resolve, reject) => {
            const result: string[][] = [];
            parseString(content, {delimiter, ignoreEmpty: true})
                .on('data', row => result.push(row))
                .on('error', reject)
                .on('end', () => resolve(result));
        }).catch(() => { throw new BadRequestError('El archivo CSV no es válido'); }) as string[][];
        const headers = (rows.shift() ?? []).map(header => header.trim());
        const resolvePaths = createImportResolver(this.paths.keys(), 'CSV', this.strictImportHeaders);
        const paths = resolvePaths(headers);
        const matched = paths.filter(path => this.paths.has(path));
        if (new Set(headers).size !== headers.length ||
            matched.some(path => matched.some(other => other.startsWith(path + '.')))) {
            throw new BadRequestError('El CSV contiene encabezados repetidos o superpuestos');
        }
        const unknownHeaders = paths.filter(path => !this.paths.has(path) && !systemFields.includes(path));
        const metadata = {
            separator: detected, headers, unknownHeaders,
            totalHeaders: headers.length, identifiedHeaders: matched.length,
        };
        const headerError = unknownHeaders.length ? 'Encabezados desconocidos en el CSV'
            : !matched.length ? 'Ningún encabezado del CSV coincide con los atributos de la entidad' : undefined;
        return {paths, rows, delimiter, metadata, headerError};
    }

    async import(
        content: string, kind: 'CSV' | 'JSON', separator?: string, onCreated?: (item: DynamicEntityRecord) => unknown,
    ) {
        const start = Date.now();
        content = content.replace(/^\uFEFF/, '');
        const csv = kind === 'CSV' ? await this.csv(content, separator) : undefined;
        const service = csv ? this.service.withCreateErrorMap(csvValidationError) : this.service;
        let rows: unknown[];
        try {
            rows = csv?.rows ?? this.service.parseImport({format: 'JSON', content});
        } catch {
            throw new BadRequestError('Expected a JSON array of records');
        }
        const resolveJsonKeys = csv ? undefined : createImportResolver(
            this.fields.map(field => field.name), 'JSON', this.strictImportHeaders,
        );
        const results: {row: number; status: 'success' | 'error'; error?: string}[] = [];
        let successCount = 0;
        for (const [index, row] of rows.entries()) {
            if (csv?.headerError) {
                results.push({row: index + 1, status: 'error', error: csv.headerError});
                continue;
            }
            try {
                let input: DynamicEntityRecordInput;
                if (csv) {
                    const cells = row as string[];
                    if (cells.length !== csv.paths.length) {
                        throw new BadRequestError(
                            `Cantidad de columnas incorrecta. La fila tiene ${cells.length} y el encabezado tiene ${csv.paths.length}.`,
                        );
                    }
                    input = Object.create(null);
                    csv.paths.forEach((path, column) => {
                        const field = this.paths.get(path);
                        const cell = cells[column];
                        if (field && cell !== '') setValue(input, path, csvValue(field, cell));
                    });
                } else if (row != null && typeof row === 'object' && !Array.isArray(row)) {
                    const keys = Object.keys(row).filter(key => !systemFields.includes(key));
                    const fields = resolveJsonKeys(keys);
                    input = Object.fromEntries(keys.map((key, index) => [fields[index], row[key]]));
                } else {
                    input = row as DynamicEntityRecordInput;
                }
                const item = await service.create(input);
                onCreated?.(item);
                successCount++;
                results.push({row: index + 1, status: 'success'});
            } catch (error) {
                if (!(error instanceof ValidationError || error instanceof BadRequestError || error instanceof SyntaxError)) throw error;
                let message = error.message;
                if (error instanceof ValidationError) {
                    const duplicate = csv ? 'Valor duplicado' : 'Duplicate value';
                    message = error.errors.map(({field, reason}) =>
                        `${field}: ${reason === 'validation.dynamic_record_unique' ? duplicate : reason}`).join(', ');
                } else if (csv && error instanceof SyntaxError) {
                    message = 'Una celda contiene un valor JSON no válido';
                }
                results.push({row: index + 1, status: 'error', error: message});
            }
        }
        const errorCount = rows.length - successCount;
        const fileName = 'import_report.' + kind.toLowerCase();
        const report = csv
            ? Readable.from(results.map(result => [result.row, result.status, result.error ?? '']))
                .pipe(format({delimiter: csv.delimiter, headers: ['row', 'status', 'error'], alwaysWriteHeaders: true}))
            : Readable.from([JSON.stringify(results, null, 2)]);
        const id = await this.files.write(fileName, 'import', report);
        return {
            ...csv?.metadata,
            id, fileName, rowCount: rows.length, successCount, errorCount, time: Date.now() - start,
            message: csv?.headerError ?? (errorCount ? 'Import completed with errors' : 'Import successful'),
        };
    }
}
