import {AbstractCrudRestProvider} from '@drax/crud-front';
import {dynamicEntityApiPath, objectIdPattern} from '@drax/dynamic-share';
import type {DynamicEntityMetadata, DynamicEntityRecord, DynamicEntityRecordInput} from '@drax/dynamic-share';

export class DynamicEntityRecordProvider extends AbstractCrudRestProvider<
    DynamicEntityRecord, DynamicEntityRecordInput, DynamicEntityRecordInput
> {
    private entityPath: string;

    constructor(tenantSlug: string, identifier: string) {
        const entityPath = dynamicEntityApiPath(tenantSlug, identifier);
        super(entityPath + '/records');
        this.entityPath = entityPath;
    }

    async metadata() {
        return await this.httpClient.get(this.entityPath + '/metadata') as DynamicEntityMetadata;
    }

    async all() {
        return await this.httpClient.get(this.basePath + '/all') as DynamicEntityRecord[];
    }

    async deleteAll() {
        return await this.httpClient.delete(this.basePath + '/all') as {deletedCount: number};
    }

    async findBy(field: string, value: string) {
        return await this.httpClient.get(
            `${this.basePath}/find-by/${encodeURIComponent(field)}/${encodeURIComponent(value)}`,
        ) as DynamicEntityRecord[];
    }

    async findOneBy(field: string, value: string) {
        return await this.httpClient.get(
            `${this.basePath}/find-one-by/${encodeURIComponent(field)}/${encodeURIComponent(value)}`,
        ) as DynamicEntityRecord;
    }

    async fileContent(url: string) {
        const prefix = this.basePath + '/files/';
        if (!url.startsWith(prefix) || !objectIdPattern.test(url.slice(prefix.length))) {
            throw new Error('Invalid Dynamic file URL');
        }
        const result = await this.httpClient.get(url, {params: {encoding: 'json'}}) as {content: string};
        return result.content;
    }
}
