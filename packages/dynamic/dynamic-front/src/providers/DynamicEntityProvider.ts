import {AbstractCrudRestProvider} from '@drax/crud-front';
import {dynamicEntityPath} from '@drax/dynamic-share';
import type {DynamicEntity, DynamicEntityInput, DynamicEntityCatalogItem, DynamicEntityTenantOption} from '@drax/dynamic-share';

function editable({identifier, label, description, tags, strictImportHeaders, collection, fields}: DynamicEntityInput): DynamicEntityInput {
    return {identifier, label, description, tags, strictImportHeaders, collection: collection || undefined, fields};
}

export class DynamicEntityProvider extends AbstractCrudRestProvider<DynamicEntity, DynamicEntityInput, DynamicEntityInput> {
    constructor(private canUpdateTenant: () => boolean = () => true) {
        super(dynamicEntityPath);
    }

    create(data: DynamicEntityInput) {
        return super.create({...editable(data), tenant: data.tenant});
    }

    update(id: string, data: DynamicEntityInput) {
        return super.update(id, {...editable(data), tenant: this.canUpdateTenant() ? data.tenant : undefined});
    }

    async hasRecords(id: string) {
        const result = await this.httpClient.get(`${this.basePath}/${encodeURIComponent(id)}/has-records`) as {hasRecords: boolean};
        return result.hasRecords;
    }

    async transition(id: string, action: 'publish' | 'archive') {
        return await this.httpClient.post(`${this.basePath}/${encodeURIComponent(id)}/${action}`, {}) as DynamicEntity;
    }

    async tenantOptions() {
        return await this.httpClient.get(this.basePath + '/tenants') as DynamicEntityTenantOption[];
    }

    async catalog() {
        return await this.httpClient.get(this.basePath + '/catalog') as DynamicEntityCatalogItem[];
    }
}
