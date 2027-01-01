import {EntityCrud} from '@drax/crud-vue';
import {DynamicEntityRecordProvider} from '@drax/dynamic-front';
import {dynamicFieldPaths, isDynamicDate, dynamicValueSchema, resolveDynamicFieldDefault} from '@drax/dynamic-share';
import type {DynamicEntityMetadata, DynamicEntityRecordInput, DynamicField} from '@drax/dynamic-share';
import type {IEntityCrudField, IEntityCrudFilter, IEntityCrudHeader, IEntityCrudRules} from '@drax/crud-share';

function componentField(field: DynamicField): IEntityCrudField {
    return {
        name: field.name,
        label: field.label,
        type: isDynamicDate(field.type) ? 'string' : field.type,
        default: field.required ? undefined : null,
        enum: field.options,
        objectFields: field.fields?.map(componentField),
        noFilter: !field.filterable,
    };
}

function formValue(field: DynamicField, value: unknown) {
    return value === '' && !field.required && !['string', 'longString'].includes(field.type) ? null : value;
}

function formInput(fields: DynamicField[], form: DynamicEntityRecordInput): DynamicEntityRecordInput {
    return Object.fromEntries(fields.flatMap(field => {
        const value = formValue(field, form[field.name]);
        if (value === undefined) return [];
        if (field.type === 'object' && value !== null && typeof value === 'object') {
            const nested = formInput(field.fields ?? [], value as DynamicEntityRecordInput);
            if (!field.required && Object.keys(nested).length === 0) return [];
            return [[field.name, nested]];
        }
        if (field.type === 'array.object' && Array.isArray(value)) {
            return [[field.name, value.map(item => formInput(field.fields ?? [], item))]];
        }
        return [[field.name, value]];
    }));
}

function applyConfiguredDefaults(fields: DynamicField[], form: DynamicEntityRecordInput) {
    for (const field of fields) {
        const defaultValue = resolveDynamicFieldDefault(field);
        if (defaultValue !== undefined) {
            form[field.name] = structuredClone(defaultValue);
        } else if (field.type === 'object' && form[field.name]) {
            applyConfiguredDefaults(field.fields ?? [], form[field.name] as DynamicEntityRecordInput);
        }
    }
}

class FormRecordProvider extends DynamicEntityRecordProvider {
    constructor(tenantSlug: string, identifier: string, private fields: DynamicField[]) {
        super(tenantSlug, identifier);
    }

    create(form: DynamicEntityRecordInput) {
        return super.create(formInput(this.fields, form));
    }

    update(id: string, form: DynamicEntityRecordInput) {
        return super.update(id, formInput(this.fields, form));
    }
}

let mount = 0;

export class DynamicEntityRecordCrud extends EntityCrud {
    name: string;
    private records: FormRecordProvider;

    constructor(readonly metadata: DynamicEntityMetadata, context: string, private invalidValue: string) {
        super();
        this.name = `DynamicEntityRecord/${metadata.tenantSlug}/${metadata.identifier}/${context}/${mount++}`;
        this.records = new FormRecordProvider(metadata.tenantSlug, metadata.identifier, metadata.fields);
    }

    get provider() { return this.records; }
    get listMode() { return 'table' as const; }
    get permissions() {
        return {
            manage: 'dynamicentityrecord:view',
            view: 'dynamicentityrecord:view',
            create: 'dynamicentityrecord:create',
            update: 'dynamicentityrecord:update',
            delete: 'dynamicentityrecord:delete',
        };
    }
    get fields(): IEntityCrudField[] { return this.metadata.fields.map(componentField); }
    get form() {
        const form = super.form;
        applyConfiguredDefaults(this.metadata.fields, form);
        return form;
    }

    get headers(): IEntityCrudHeader[] {
        const fields = dynamicFieldPaths(this.metadata.fields).filter(([, field]) => field.column)
            .map(([key, field]) => ({key, title: field.label, sortable: field.sortable}));
        return fields.length ? fields : [{key: '_id', title: 'ID', sortable: true}];
    }

    get filters(): IEntityCrudFilter[] {
        return dynamicFieldPaths(this.metadata.fields).filter(([, field]) => field.filterable).map(([name, field]) => {
            const config = componentField(field);
            const type = isDynamicDate(field.type) ? 'date' : field.type.replace(/^array\./, '') as IEntityCrudField['type'];
            const operator = field.type === 'string' || field.type === 'longString' || field.type === 'array.string' ? 'like'
                : type === 'date' ? 'range' : 'eq';
            return {
                ...config, name, type: type === 'longString' ? 'string' : type, default: null, operator,
                ...(field.type === 'datetime' && {endOfDay: true}),
            };
        });
    }

    get rules(): IEntityCrudRules {
        return Object.fromEntries(this.metadata.fields.map(field => [
            field.name, [(value: unknown) => {
                if (value == null) return !field.required || this.invalidValue;
                if (field.type === 'object' || field.type === 'array.object') return true;
                return dynamicValueSchema(field).safeParse(formValue(field, value)).success || this.invalidValue;
            }],
        ]));
    }

    get groupingFields() { return dynamicFieldPaths(this.metadata.fields).filter(([, field]) => field.groupable); }
    get searchEnable() { return dynamicFieldPaths(this.metadata.fields).some(([, field]) => field.searchable); }
    get isFilterable() { return this.filtersEnable; }
    get filterButtons() { return this.filtersEnable; }
    get filtersEnable() { return this.filters.length > 0; }
    get dynamicFiltersEnable() { return false; }
    get isViewable() { return this.metadata.permissions.view; }
    get isCreatable() { return this.metadata.permissions.create; }
    get isEditable() { return this.metadata.permissions.update; }
    get isDeletable() { return this.metadata.permissions.delete; }
    get isImportable() { return this.metadata.permissions.create; }
    get isExportable() { return this.metadata.permissions.view; }
    get exportHeaders() { return ['_id', ...this.metadata.fields.map(field => field.name)]; }
    get exportFileName() { return this.metadata.identifier; }
    get exportPretty() { return false; }
}
