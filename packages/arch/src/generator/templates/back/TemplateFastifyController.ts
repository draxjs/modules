import {IEntitySchema} from "../../../interfaces/IEntitySchema";

function assertField(entity: IEntitySchema, option: 'tenantField' | 'userField'): void {
    const field = entity[option]
    if (field && !entity.schema[field]) {
        throw new Error(`${entity.name}: ${option} '${field}' is not a field of the schema`)
    }
}

function getTenantField(entity: IEntitySchema): string {
    assertField(entity, 'tenantField')
    return entity.tenantField ?? "tenant"
}

function getUserField(entity: IEntitySchema): string {
    assertField(entity, 'userField')
    if (entity.userField) {
        return entity.userField
    }
    return !entity.schema.user && entity.schema.createdBy ? "createdBy" : "user"
}

function hasTenantField(entity: IEntitySchema): boolean {
    return !!entity.schema[getTenantField(entity)]
}

function hasUserField(entity: IEntitySchema): boolean {
    return !!entity.schema[getUserField(entity)]
}

export const TemplateFastifyController = (entity: IEntitySchema) => `
import ${entity.name}ServiceFactory from "../factory/services/${entity.name}ServiceFactory.js";
import {AbstractFastifyController} from "@drax/crud-back";
import ${entity.name}Permissions from "../permissions/${entity.name}Permissions.js";
import type {I${entity.name}, I${entity.name}Base} from "../interfaces/I${entity.name}";

class ${entity.name}Controller extends AbstractFastifyController<I${entity.name}, I${entity.name}Base, I${entity.name}Base>   {

    constructor() {
        super(${entity.name}ServiceFactory.instance, ${entity.name}Permissions)
        this.tenantField = "${getTenantField(entity)}";
        this.userField = "${getUserField(entity)}";
        
        this.tenantFilter = ${hasTenantField(entity)};
        this.tenantSetter = ${hasTenantField(entity)};
        this.tenantAssert = ${hasTenantField(entity)};
        
        this.userFilter = ${hasUserField(entity)};
        this.userSetter = ${hasUserField(entity)};
        this.userAssert = ${hasUserField(entity)};
    }

}

export default ${entity.name}Controller;
export {
    ${entity.name}Controller
}

`
