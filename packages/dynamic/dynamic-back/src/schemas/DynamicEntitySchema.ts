import {mongoose, ValidationError} from '@drax/common-back';
import {z} from 'zod';
import {
    collectionPattern, dynamicDateFormats, dynamicFieldPaths, dynamicFieldTypes, dynamicOptionMaxLength,
    hasValidDynamicOption, identifierPattern, isDynamicDate, multipleOptionsRequired, objectIdPattern,
    resolveDynamicFieldDefault, supportsDynamicIndex, supportsDynamicUnique,
} from '@drax/dynamic-share';
import type {DynamicField, DynamicFieldType} from '@drax/dynamic-share';

const reserved = new Set([
    ...Object.getOwnPropertyNames(Object.prototype),
    ...Object.keys((mongoose.Schema as typeof mongoose.Schema & {reserved: Record<string, unknown>}).reserved),
    '_id', '__v', '__t', '_doc',
    'tenant', 'createdAt', 'updatedAt', 'id', 'schema', 'collection', 'db', 'errors',
    'isNew', 'save', 'model', 'init', 'validate', 'invalidate', 'get', 'set', 'toObject',
]);
const fieldName = z.string().max(64, 'validation.dynamic_field_name_length')
    .regex(/^[\p{L}_()#\/:-][\p{L}\p{M}0-9_()#\/:-]*$/u, 'validation.dynamic_field_name')
    .refine(value => !reserved.has(value), 'validation.dynamic_field_name');
const label = z.string({error: issue => issue.input == null ? 'validation.required' : undefined})
    .trim().min(1, 'validation.required').max(160, 'validation.dynamic_label_length');
const fieldTypes = Object.keys(dynamicFieldTypes) as DynamicFieldType[];
const fieldLength = z.number('validation.dynamic_field_length')
    .int('validation.dynamic_field_length').nonnegative('validation.dynamic_field_length').optional();

function hasPresentation(field: DynamicField): boolean {
    return field.column || field.searchable || field.filterable || field.sortable || field.groupable ||
        Boolean(field.fields?.some(hasPresentation));
}

function hasUnique(field: DynamicField): boolean {
    return Boolean(field.unique || field.fields?.some(hasUnique));
}

function hasIndex(field: DynamicField): boolean {
    return Boolean(field.indexed || field.fields?.some(hasIndex));
}

function fieldsSchema(depth: number): z.ZodType<DynamicField[]> {
    return z.array(z.strictObject({
        name: fieldName,
        label,
        type: z.enum(fieldTypes, 'validation.dynamic_field_type'),
        required: z.boolean().default(false),
        unique: z.boolean().default(false),
        indexed: z.boolean().default(false),
        dateFormat: z.enum(dynamicDateFormats, 'validation.dynamic_date_format').optional(),
        default: z.json().optional(),
        options: z.array(z.string().min(1, 'validation.required').max(dynamicOptionMaxLength, 'validation.dynamic_option_length'))
            .min(1, 'validation.required').max(100, 'validation.dynamic_options_limit').optional(),
        fields: depth < 4 ? fieldsSchema(depth + 1).optional() : z.never('validation.dynamic_field_depth').optional(),
        minLength: fieldLength,
        maxLength: fieldLength,
        min: z.number().optional(),
        max: z.number().optional(),
        column: z.boolean().default(false),
        searchable: z.boolean().default(false),
        filterable: z.boolean().default(false),
        sortable: z.boolean().default(false),
        groupable: z.boolean().default(false),
    }).superRefine(({type, name, options}, context) => {
        if (type.endsWith('enum') && !hasValidDynamicOption(options)) {
            // Replace only the minimum-length errors for this field's empty list or entries.
            context.issues = context.issues.filter(issue => issue.path?.[0] !== 'options' || issue.code !== 'too_small');
            context.addIssue({code: 'custom', path: ['options'], message: multipleOptionsRequired, params: {name}});
        } else if (type.endsWith('enum') !== Boolean(options?.length) || (options && new Set(options).size !== options.length)) {
            context.addIssue({code: 'custom', path: ['options'], message: 'validation.dynamic_field_option'});
        }
    })).max(100, 'validation.dynamic_fields_limit').superRefine((fields, context) => {
        const names = new Set<string>();
        fields.forEach((field, index) => {
            const issue = (key: string, message = 'validation.dynamic_field_option') =>
                context.addIssue({code: 'custom', path: [index, key], message});
            if (names.has(field.name)) issue('name', 'validation.unique');
            names.add(field.name);
            const type = dynamicFieldTypes[field.type];
            const isObject = type.storage === 'Object';
            if (isObject !== Boolean(field.fields?.length)) issue('fields');
            for (const key of ['minLength', 'maxLength'] as const) {
                if (field[key] !== undefined && !['string', 'longString', 'array.string'].includes(field.type)) issue(key);
            }
            for (const key of ['min', 'max'] as const) {
                if (field[key] !== undefined && type.storage !== 'Number') issue(key);
            }
            if (field.minLength > field.maxLength) issue('maxLength');
            if (field.min > field.max) issue('max');
            if (field.unique && !supportsDynamicUnique(field.type)) issue('unique', 'validation.dynamic_unique_type');
            if (field.indexed && !supportsDynamicIndex(field.type)) issue('indexed');
            if (field.dateFormat && !isDynamicDate(field.type)) issue('dateFormat');
            if (field.type === 'array.object' && field.fields?.some(hasUnique)) issue('fields', 'validation.dynamic_unique_type');
            if (field.type === 'array.object' && field.fields?.some(hasIndex)) issue('fields');
            if (field.searchable && !type.search) issue('searchable');
            if (field.filterable && !type.operators.length) issue('filterable');
            if (field.sortable && !type.sort) issue('sortable');
            if (field.groupable && (!type.group || (depth === 0 && field.name === 'count'))) issue('groupable');
            if (field.type === 'array.object' && field.fields?.some(hasPresentation)) issue('fields');
            if (field.default !== undefined && resolveDynamicFieldDefault(field) === undefined) {
                issue('default', 'validation.dynamic_default');
            }
        });
    });
}

// MongoDB allows 64 indexes per collection. _id and tenant with _id use two of them.
const maxFieldIndexes = 62;

export function exceedsIndexLimit(fields: DynamicField[]) {
    return dynamicFieldPaths(fields).filter(([, field]) => field.unique || field.indexed).length > maxFieldIndexes;
}

const collectionName = z.string({error: issue => issue.input == null ? 'validation.required' : 'validation.dynamic_collection'})
    .trim().min(1, {error: 'validation.required', abort: true})
    .max(100, 'validation.dynamic_collection');

export const DynamicPhysicalCollectionSchema = collectionName.regex(collectionPattern, 'validation.dynamic_collection');

export const DynamicEntitySchema = z.strictObject({
    identifier: z.string().max(64, 'validation.dynamic_identifier_length').regex(identifierPattern, 'validation.dynamic_identifier_format'),
    label,
    description: z.string().optional(),
    tags: z.array(z.string()).optional(),
    strictImportHeaders: z.boolean().optional(),
    collection: DynamicPhysicalCollectionSchema.optional(),
    fields: fieldsSchema(0).refine(fields => !exceedsIndexLimit(fields), 'validation.dynamic_indexes_limit'),
});

export const DynamicEntityUpdateSchema = DynamicEntitySchema.extend({
    collection: collectionName
        .regex(/^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/, 'validation.dynamic_collection')
        .describe('Collection suffix. The server adds the tenant prefix.'),
});

export const DynamicEntityInputSchema = DynamicEntityUpdateSchema.extend({
    tenant: z.string('validation.dynamic_tenant').regex(objectIdPattern, 'validation.dynamic_tenant').nullish(),
});

export const PublishDynamicEntitySchema = DynamicEntitySchema.extend({
    collection: DynamicPhysicalCollectionSchema,
    fields: DynamicEntitySchema.shape.fields.refine(fields => fields.length > 0, 'validation.required'),
});

class DynamicEntityValidationError extends ValidationError {
    get body() {
        const body = super.body;
        if (!this.errors.some(error => error.reason === multipleOptionsRequired)) return body;
        const messages = this.errors.map(error => error.value?.message ?? `${error.field}: ${error.reason}`);
        return {...body, message: messages.join(', ')};
    }
}

export function parseDynamicEntitySchema<T>(schema: z.ZodType<T>, input: unknown): T {
    const result = schema.safeParse(input, {
        error: issue => {
            if (issue.code === 'unrecognized_keys') return 'validation.dynamic_unknown_fields';
            if (issue.code === 'invalid_type' && issue.input === undefined) return 'validation.required';
            if (issue.path?.includes('default')) return 'validation.dynamic_default';
            return 'validation.invalid';
        },
    });
    if (result.success) return result.data;
    throw new DynamicEntityValidationError(result.error.issues.map(issue => {
        const error = {field: issue.path.join('.'), reason: issue.message};
        if (issue.code !== 'custom' || issue.message !== multipleOptionsRequired) return error;
        return {...error, value: {message: issue.params.name + ': tenés que ingresar al menos una opción en Valores permitidos'}};
    }));
}
