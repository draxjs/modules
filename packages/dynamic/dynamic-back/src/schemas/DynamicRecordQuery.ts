import {z} from 'zod';
import {BadRequestError, mongoose} from '@drax/common-back';
import {dynamicFieldPaths, dynamicFieldTypes, formatDynamicFieldValue, isDynamicDate, objectIdPattern, parseDynamicFieldDate} from '@drax/dynamic-share';
import type {DynamicField} from '@drax/dynamic-share';
import type {IDraxFieldFilter} from '@drax/crud-share';

const dateIntervals = ['year', 'month', 'week', 'day', 'hour', 'minute', 'second'] as const;
export const dateIntervalSchema = z.enum(dateIntervals);
const valueParsers: Record<string, z.ZodType> = {
    number: z.union([z.number(), z.string().trim().min(1)]).pipe(z.coerce.number()),
    boolean: z.union([z.boolean(), z.enum(['true', 'false']).transform(value => value === 'true')]),
    string: z.string(),
    longString: z.string(),
    enum: z.string(),
};
const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export class DynamicRecordQuery {
    private paths: Map<string, DynamicField>;

    constructor(fields: DynamicField[]) {
        this.paths = new Map(dynamicFieldPaths(fields));
    }

    private value(field: string, value: unknown) {
        if (field === '_id' && typeof value === 'string' && objectIdPattern.test(value)) {
            return new mongoose.Types.ObjectId(value);
        }
        const config = this.paths.get(field);
        if (config && isDynamicDate(config.type)) {
            const parsed = parseDynamicFieldDate(config, value);
            if (parsed) return parsed;
            throw new BadRequestError(`Invalid filter value for ${field}`);
        }
        const type = config?.type.replace(/^array\./, '');
        const parsed = valueParsers[type]?.safeParse(value);
        if (!parsed?.success) throw new BadRequestError(`Invalid filter value for ${field}`);
        return parsed.data;
    }

    match(filters: IDraxFieldFilter[] = [], search = '') {
        const all: Record<string, unknown>[] = [];
        const groups = new Map<string, Record<string, unknown>[]>();
        for (const {field, operator, value, orGroup} of filters) {
            const config = this.paths.get(field);
            const operators: readonly string[] = config?.filterable
                ? dynamicFieldTypes[config.type].operators
                : field === '_id' ? ['eq', 'ne', 'in', 'nin'] : [];
            if (!operators.includes(operator)) throw new BadRequestError(`Invalid filter or operator for ${field}`);
            let condition: unknown;
            if (operator === 'empty') {
                const empty = config.type.startsWith('array.') ? [null, []]
                    : config.type === 'string' || config.type === 'longString' ? [null, ''] : [null];
                condition = {$in: empty};
            } else if (operator === 'like') {
                condition = {$regex: escape(String(this.value(field, value))), $options: 'i'};
            } else if (operator === 'in' || operator === 'nin') {
                const values = Array.isArray(value) ? value : String(value).split(',');
                condition = {['$' + operator]: values.map(entry => this.value(field, entry))};
            } else {
                condition = {['$' + operator]: this.value(field, value)};
            }
            const entry = {[field]: condition};
            if (orGroup) {
                if (!groups.has(orGroup)) groups.set(orGroup, []);
                groups.get(orGroup).push(entry);
            } else {
                all.push(entry);
            }
        }
        for (const group of groups.values()) all.push({$or: group});
        if (search) {
            const regex = {$regex: escape(search), $options: 'i'};
            const matches = [...this.paths].filter(([, field]) => field.searchable).map(([path]) => ({[path]: regex}));
            all.push(matches.length ? {$or: matches} : {_id: {$exists: false}});
        }
        return all;
    }

    sort(field = '', order: 'asc' | 'desc' | boolean = 'asc'): Record<string, 1 | -1> {
        const direction = order === 'desc' ? -1 : 1;
        if (!field || field === '_id') return {_id: direction};
        if (!this.paths.get(field)?.sortable) throw new BadRequestError(`Invalid sort field ${field}`);
        return {[field]: direction, _id: direction};
    }

    group(fields: string[], unit: string) {
        const interval = dateIntervalSchema.safeParse(unit);
        if (!interval.success || !fields.length || fields.length > 10 || new Set(fields).size !== fields.length) {
            throw new BadRequestError('Invalid grouping fields or date interval');
        }
        const keys: Record<string, unknown> = {};
        const totals: Record<string, unknown> = {};
        fields.forEach((path, index) => {
            const config = this.paths.get(path);
            if (!config?.groupable) throw new BadRequestError(`Invalid grouping field ${path}`);
            const name = `field${index}`;
            if (config.type === 'number') totals[name] = {$sum: '$' + path};
            else keys[name] = isDynamicDate(config.type)
                ? {$dateTrunc: {date: '$' + path, unit: interval.data, startOfWeek: 'monday'}}
                : {$ifNull: ['$' + path, null]};
        });
        return {keys, totals};
    }

    formatField(path: string, value: unknown) {
        const field = this.paths.get(path);
        return field ? formatDynamicFieldValue(field, value) : value;
    }

    exportColumns(fields: string[]) {
        if (fields.some(field => !this.paths.has(field) && !['_id', 'tenant', 'createdAt', 'updatedAt'].includes(field))) {
            throw new BadRequestError('Invalid export column');
        }
        return fields;
    }
}
