import type {TenantPolicy} from "../enums/TenantPolicy";

type IRolePermissions = string[]

interface IRoleBase{
    _id?: string
    id?: string
    name: string
    icon?: string
    color?: string
    permissions: string[]
    childRoles?: string[]
    tenantPolicy?: TenantPolicy
    readonly: boolean | number
    createdAt?: string
    updatedAt?: string
}

interface IRole{
    _id: string
    id?: string
    name: string
    icon?: string
    color?: string
    permissions: IRolePermissions
    childRoles?: IRole[]
    tenantPolicy?: TenantPolicy
    readonly: boolean | number
    createdAt?: string
    updatedAt?: string
}


export {IRole, IRoleBase, IRolePermissions}
