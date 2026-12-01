import {z} from 'zod';

export const dynamicEntityPath = '/api/dynamic-entities';
export const dynamicEntityManage = 'dynamicentity:manage';
export const dynamicRecordPermissions = {
    View: 'dynamicentityrecord:view',
    Create: 'dynamicentityrecord:create',
    Update: 'dynamicentityrecord:update',
    Delete: 'dynamicentityrecord:delete',
} as const;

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
    enum: {storage: 'String', operators: equality, search: false, sort: true, group: true},
    'array.string': {storage: 'String', operators: equality, search: false, sort: false, group: false},
    'array.number': {storage: 'Number', operators: equality, search: false, sort: false, group: false},
    'array.enum': {storage: 'String', operators: equality, search: false, sort: false, group: false},
    object: {storage: 'Object', operators: none, search: false, sort: false, group: false},
    'array.object': {storage: 'Object', operators: none, search: false, sort: false, group: false},
} as const;

export type DynamicFieldType = keyof typeof dynamicFieldTypes;
export function supportsDynamicUnique(type: DynamicFieldType) {
    return type !== 'object' && !type.startsWith('array.');
}

export interface DynamicField {
    name: string;
    label: string;
    type: DynamicFieldType;
    required: boolean;
    unique?: boolean;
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

export type DynamicEntityMetadata = Pick<DynamicEntity, 'identifier' | 'label' | 'fields' | 'tenantSlug'> & {
    permissions: {
        view: boolean;
        create: boolean;
        update: boolean;
        delete: boolean;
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

export const dynamicDateInput = z.union([
    z.date(), z.iso.date(), z.iso.datetime({offset: true}),
]).transform(value => new Date(value));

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
            value = dynamicDateInput;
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

export function dynamicRecordSchema(fields: DynamicField[], defaults = false, partial = false): z.ZodType<DynamicEntityRecordInput> {
    return z.strictObject(Object.fromEntries(fields.map(field => {
        let value = dynamicValueSchema(field, defaults);
        if (defaults && field.default !== undefined) {
            const schema = value;
            value = z.preprocess(input => input === undefined ? field.default : input, schema);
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
