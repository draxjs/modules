import {EntityCrud} from '@drax/crud-vue';
import type {IEntityCrudField, IEntityCrudHeader} from '@drax/crud-share';
import {DynamicEntityProvider} from '@drax/dynamic-front';

export class DynamicEntityCrud extends EntityCrud {
    name = 'DynamicEntity';
    private definitions: DynamicEntityProvider;

    constructor(canUpdateTenant?: () => boolean) {
        super();
        this.definitions = new DynamicEntityProvider(canUpdateTenant);
    }

    get provider() { return this.definitions; }
    get listMode() { return 'table' as const; }
    get permissions() {
        return {
            manage: 'dynamicentity:manage',
            view: 'dynamicentity:view',
            create: 'dynamicentity:create',
            createGlobal: 'dynamicentity:createGlobal',
            update: 'dynamicentity:update',
            delete: 'dynamicentity:delete',
        };
    }

    get fields(): IEntityCrudField[] {
        return [
            {name: 'identifier', label: 'identifier', type: 'string', default: '', md: 6},
            {name: 'label', label: 'label', type: 'string', default: '', md: 6},
            {name: 'tenant', label: 'tenant', type: 'string', default: null, md: 6},
            {name: 'collection', label: 'collection', type: 'string', default: '', md: 6},
            {name: 'status', label: 'status', type: 'string', default: 'draft', readonly: true, md: 6},
            {name: 'tags', label: 'tags', type: 'array.string', default: [], md:6},
            {name: 'description', label: 'description', type: 'longString', default: '', rows: 4},
            {name: 'strictImportHeaders', label: 'strictImportHeaders', type: 'boolean', default: true},
            {name: 'fields', label: 'fields', type: 'array.object', default: []},
        ];
    }

    get createFields() { return this.fields.filter(field => field.name !== 'status'); }
    get headers(): IEntityCrudHeader[] {
        return [
            ...this.fields.filter(field => field.name !== 'fields')
                .map(field => ({key: field.name, title: field.label, sortable: !['collection', 'tenant'].includes(field.name)})),
            {key: 'createdAt', title: 'createdAt', sortable: true},
            {key: 'updatedAt', title: 'updatedAt', sortable: true},
        ];
    }

    get selectedHeaders(): string[] {
        return super.selectedHeaders.filter(key => !['tags', 'description', 'strictImportHeaders', 'updatedAt'].includes(key));
    }

    get filters() { return []; }
    get isImportable() { return false; }
    get isExportable() { return false; }
    get isFilterable() { return false; }
    get filterButtons() { return false; }
    get filtersEnable() { return false; }
    get dynamicFiltersEnable() { return false; }
    get isRecordJsonEnabled() { return false; }
    get dialogFullscreen() { return true; }
    get isDeletable() { return false; }
}
