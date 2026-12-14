import {dynamicFieldTypes, objectIdPattern} from '@drax/dynamic-share';
import type {DynamicFieldType} from '@drax/dynamic-share';
import {DynamicEntityMongoRepository} from '../repository/mongo/DynamicEntityMongoRepository.js';
import {DynamicEntitySchema} from '../schemas/DynamicEntitySchema.js';

interface LegacyField {
    name: string;
    type: string;
    default?: string;
    required?: boolean;
    validationRegex?: string;
    options?: string[];
    fields?: LegacyField[];
}

function mapField(field: LegacyField, issues: string[], parent = '', underArray = false): unknown {
    const path = parent + field.name;
    if (!Object.prototype.hasOwnProperty.call(dynamicFieldTypes, field.type)) issues.push(`${path}: unsupported type ${field.type}`);
    if (field.validationRegex) issues.push(`${path}: review validationRegex`);
    const type = field.type as DynamicFieldType;
    let value: unknown = field.default;
    if (value !== undefined && !['string', 'longString', 'enum', 'date'].includes(type)) {
        try {
            value = JSON.parse(field.default);
        } catch {
            issues.push(`${path}: invalid typed default`);
        }
    }
    return {
        name: field.name, label: field.name, type, required: field.required ?? false, default: value,
        ...(field.options?.length && {options: field.options}),
        ...(field.fields?.length && {fields: field.fields.map(child => mapField(child, issues, path + '.', underArray || type === 'array.object'))}),
        column: !underArray,
    };
}

/** Explicitly copies compatible legacy definitions. The original collection is read-only. */
export async function migrateDynamicForms(repository = new DynamicEntityMongoRepository()) {
    const report: {id: string; identifier: string; status: 'copied' | 'already-copied' | 'review'; issues?: string[]}[] = [];
    for await (const legacy of repository.legacyDefinitions()) {
        const id = String(legacy._id);
        const identifier = String(legacy.identifier ?? '');
        if (objectIdPattern.test(id) && await repository.isLegacyCopy(id)) {
            report.push({id, identifier, status: 'already-copied'});
            continue;
        }
        const issues: string[] = [];
        if (!objectIdPattern.test(id)) issues.push('Invalid legacy ObjectId');
        const parsed = DynamicEntitySchema.safeParse({
            identifier, label: identifier,
            fields: Array.isArray(legacy.fields) ? legacy.fields.map(field => mapField(field, issues)) : legacy.fields,
        });
        if (!parsed.success) issues.push(...parsed.error.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`));
        if (parsed.success && !issues.length) {
            try {
                await repository.insertLegacy(id, parsed.data);
                report.push({id, identifier, status: 'copied'});
                continue;
            } catch (error) {
                if (error.code !== 11000) throw error;
                if (await repository.isLegacyCopy(id)) {
                    report.push({id, identifier, status: 'already-copied'});
                    continue;
                }
                issues.push(error.keyPattern?.label ? 'Duplicate label' : 'Duplicate identifier or ObjectId');
            }
        }
        report.push({id, identifier, status: 'review', issues});
    }
    return report;
}
