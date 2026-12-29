import {z} from 'zod';

export const dynamicEntityPath = '/api/dynamic-entities';

export const identifierPattern = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
export const dynamicCollectionPrefix = 'dynamic_';
export const dynamicGlobalScope = 'global';

export function normalizeDynamicTenantName(name: string) {
    const slug = name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
        .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return (slug && /^[a-z]/.test(slug) ? slug : slug ? 'tenant-' + slug : 'tenant')
        .slice(0, 40).replace(/-+$/, '');
}

export function dynamicScopedCollectionPrefix(scope: string) {
    return dynamicCollectionPrefix + scope.replace(/-/g, '_') + '_';
}

export function dynamicEntityApiPath(scope: string, identifier: string) {
    return `${dynamicEntityPath}/${encodeURIComponent(scope)}/${encodeURIComponent(identifier)}`;
}
export const collectionPattern = /^dynamic_[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/;
export const objectIdPattern = /^[0-9a-f]{24}$/i;

const equality = ['eq', 'ne', 'in', 'nin', 'empty'] as const;
const range = [...equality, 'gt', 'gte', 'lt', 'lte'] as const;
const text = [...equality, 'like'] as const;
const none = [] as const;

export const dynamicFieldTypes = {
    string: {storage: 'String', operators: text, search: true, sort: true, group: true},
    longString: {storage: 'String', operators: text, search: true, sort: true, group: false},
    number: {storage: 'Number', operators: range, search: false, sort: true, group: true},
    boolean: {storage: 'Boolean', operators: equality, search: false, sort: true, group: true},
    date: {storage: 'Date', operators: range, search: false, sort: true, group: true},
    datetime: {storage: 'Date', operators: range, search: false, sort: true, group: true},
    enum: {storage: 'String', operators: equality, search: false, sort: true, group: true},
    'array.string': {storage: 'String', operators: text, search: false, sort: false, group: false},
    'array.number': {storage: 'Number', operators: equality, search: false, sort: false, group: false},
    'array.enum': {storage: 'String', operators: equality, search: false, sort: false, group: false},
    object: {storage: 'Object', operators: none, search: false, sort: false, group: false},
    'array.object': {storage: 'Object', operators: none, search: false, sort: false, group: false},
} as const;

export type DynamicFieldType = keyof typeof dynamicFieldTypes;
export function supportsDynamicUnique(type: DynamicFieldType) {
    return type !== 'object' && !type.startsWith('array.');
}

export function supportsDynamicIndex(type: DynamicFieldType) {
    return dynamicFieldTypes[type].operators.length > 0;
}

export const multipleOptionsRequired = 'validation.dynamic_multiple_options_required';
export const dynamicOptionMaxLength = 200;

export function hasValidDynamicOption(options?: string[]) {
    return Boolean(options?.some(option => option.trim() && option.length <= dynamicOptionMaxLength));
}

export interface DynamicField {
    name: string;
    label: string;
    type: DynamicFieldType;
    required: boolean;
    unique?: boolean;
    indexed?: boolean;
    dateFormat?: DynamicDateFormat;
    default?: unknown;
    options?: string[];
    fields?: DynamicField[];
    minLength?: number;
    maxLength?: number;
    min?: number;
    max?: number;
    column: boolean;
    searchable: boolean;
    filterable: boolean;
    sortable: boolean;
    groupable: boolean;
}

export interface DynamicEntityInput {
    identifier: string;
    label: string;
    description?: string;
    tags?: string[];
    strictImportHeaders?: boolean;
    collection?: string;
    tenant?: string | null;
    fields: DynamicField[];
}

export interface DynamicEntity extends DynamicEntityInput {
    tenantSlug: string;
    tenantDetails?: {name: string} | null;
    _id: string;
    status: 'draft' | 'published' | 'archived';
    createdAt: string;
    updatedAt: string;
}

export type DynamicEntityMetadata = Pick<DynamicEntity, 'identifier' | 'label' | 'description' | 'fields' | 'tenantSlug'> & {
    permissions: {
        view: boolean;
        create: boolean;
        update: boolean;
        delete: boolean;
        deleteAll?: boolean;
    };
};

export interface DynamicEntityTenantOption {
    _id: string;
    name: string;
}

export type DynamicEntityCatalogItem = Pick<DynamicEntity, 'identifier' | 'label' | 'tenantSlug'>;
export type DynamicEntityRecordInput = Record<string, unknown>;
export type DynamicEntityRecord = DynamicEntityRecordInput & {
    _id: string;
    tenant: string | null;
    createdAt: string;
    updatedAt: string;
};

export const dynamicDateFormats = ['iso', 'dmy', 'mdy', 'ymd'] as const;
export type DynamicDateFormat = typeof dynamicDateFormats[number];

export function isDynamicDate(type: DynamicFieldType): type is 'date' | 'datetime' {
    return type === 'date' || type === 'datetime';
}

export const dynamicDateInput = z.union([
    z.date(), z.iso.date(), z.iso.datetime({offset: true}),
]).transform(value => new Date(value));

export function parseDynamicDate(value: unknown, format?: DynamicDateFormat, withTime = false) {
    let input = value;
    if (typeof value === 'string' && format && format !== 'iso') {
        const pattern = format === 'ymd'
            ? /^(\d{4})\/(\d{2})\/(\d{2})(?: (\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?))?$/
            : /^(\d{2})\/(\d{2})\/(\d{4})(?: (\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?))?$/;
        const match = pattern.exec(value);
        if (match) {
            const [, first, second, third, time] = match;
            const [year, month, day] = {
                dmy: [third, second, first],
                mdy: [third, first, second],
                ymd: [first, second, third],
            }[format];
            input = `${year}-${month}-${day}${time ? 'T' + time + 'Z' : ''}`;
        }
    }
    if (withTime && typeof input === 'string' && !input.includes('T')) return undefined;
    const result = dynamicDateInput.safeParse(input);
    return result.success ? result.data : undefined;
}

export function parseDynamicFieldDate(field: DynamicField, value: unknown, requireTime = false) {
    const date = parseDynamicDate(value, field.dateFormat, requireTime && field.type === 'datetime');
    if (date && field.type === 'date' && field.dateFormat) {
        return new Date(date.toISOString().slice(0, 10));
    }
    return date;
}

export function formatDynamicFieldValue(field: DynamicField, value: unknown): unknown {
    if (value == null) return value;
    if (field.type === 'object') return formatDynamicRecordDates(field.fields ?? [], value as DynamicEntityRecordInput);
    if (field.type === 'array.object' && Array.isArray(value)) {
        return value.map(item => formatDynamicRecordDates(field.fields ?? [], item));
    }
    if (!isDynamicDate(field.type)) return value;
    const date = parseDynamicDate(value, field.dateFormat);
    if (!date) return value;
    const iso = date.toISOString();
    // Definitions predating dateFormat emitted complete ISO timestamps for date.
    if (!field.dateFormat) return iso;
    const [dayPart, time] = iso.split('T');
    if (field.dateFormat === 'iso') return field.type === 'date' ? dayPart : iso;
    const [year, month, day] = dayPart.split('-');
    const humanDate = {
        dmy: `${day}/${month}/${year}`,
        mdy: `${month}/${day}/${year}`,
        ymd: `${year}/${month}/${day}`,
    }[field.dateFormat];
    const clock = time.replace(/(?:\.000)?Z$/, '');
    return field.type === 'date' ? humanDate : `${humanDate} ${clock}`;
}

export function formatDynamicRecordDates(fields: DynamicField[], record: DynamicEntityRecordInput): DynamicEntityRecordInput {
    const formatted = {...record};
    for (const field of fields) {
        if (Object.prototype.hasOwnProperty.call(record, field.name)) {
            formatted[field.name] = formatDynamicFieldValue(field, record[field.name]);
        }
    }
    return formatted;
}

export function dynamicValueSchema(field: DynamicField, defaults = false): z.ZodType {
    const type = field.type.replace(/^array\./, '');
    let value: z.ZodType;
    switch (type) {
        case 'object':
            value = dynamicRecordSchema(field.fields ?? [], defaults);
            break;
        case 'number':
            value = z.number().min(field.min ?? -Infinity).max(field.max ?? Infinity);
            break;
        case 'boolean':
            value = z.boolean();
            break;
        case 'date':
        case 'datetime':
            value = z.preprocess(
                input => parseDynamicFieldDate(field, input, true) ?? input,
                z.date(),
            );
            break;
        case 'enum':
            value = z.enum(field.options ?? []);
            break;
        default:
            value = z.string().min(Math.max(field.minLength ?? 0, field.required && !field.type.startsWith('array.') ? 1 : 0)).max(field.maxLength ?? Infinity);
    }
    if (field.type.startsWith('array.')) value = z.array(value);
    return field.required ? value : value.nullable();
}

export function resolveDynamicFieldDefault(field: DynamicField): unknown {
    const value = field.default;
    if (value === undefined) return undefined;
    const schema = dynamicValueSchema(field);
    if (schema.safeParse(value).success) return value;
    if (typeof value !== 'string' || ['string', 'longString', 'enum', 'date', 'datetime'].includes(field.type)) {
        return undefined;
    }

    // Interpret typed defaults here; the designer saves the original text as entered.
    let parsed: unknown;
    try {
        parsed = JSON.parse(value);
    } catch {
        return undefined;
    }
    return schema.safeParse(parsed).success ? parsed : undefined;
}

export function dynamicRecordSchema(fields: DynamicField[], defaults = false, partial = false): z.ZodType<DynamicEntityRecordInput> {
    return z.strictObject(Object.fromEntries(fields.map(field => {
        let value = dynamicValueSchema(field, defaults);
        const defaultValue = defaults ? resolveDynamicFieldDefault(field) : undefined;
        if (defaultValue !== undefined) {
            const schema = value;
            value = z.preprocess(input => input === undefined ? defaultValue : input, schema);
        } else if (partial || !field.required) {
            value = value.optional();
        }
        return [field.name, value];
    })));
}

export function dynamicFieldPaths(fields: DynamicField[], prefix = ''): [string, DynamicField][] {
    return fields.flatMap(field => {
        const path = prefix + field.name;
        const entry: [string, DynamicField] = [path, field];
        return field.type === 'object' ? [entry, ...dynamicFieldPaths(field.fields ?? [], path + '.')] : [entry];
    });
}
