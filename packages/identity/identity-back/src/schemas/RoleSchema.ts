import {TenantPolicy} from "@drax/identity-share"
import {z, object, string, array, boolean, iso} from "zod"

const TenantPolicySchema = z.enum(TenantPolicy)

const RoleBaseSchema = object({
    name: string({ error: "validation.required" })
        .min(1, "validation.required")
        .regex(/^[A-Z]/, "validation.startWithUpperCase"),
    permissions: array(string()).optional(),
    icon: string().optional(),
    color: string().optional(),
    tenantPolicy: TenantPolicySchema.optional(),
    childRoles: array(string()).optional(),
})

const RoleCreateSchema = RoleBaseSchema.extend({
    tenantPolicy: TenantPolicySchema.default(TenantPolicy.Optional),
})

const RoleSchema = RoleCreateSchema.extend({
    _id: string(),
    id: string().optional(),
    permissions: array(string()).optional(),
    icon: string().optional(),
    color: string().optional(),
    readonly: boolean(),
    childRoles: array(object({
        _id: string(),
        id: string().optional(),
        name: string()
    })).optional(),
    createdAt: iso.datetime().optional(),
    updatedAt: iso.datetime().optional()
})



export default RoleSchema

export {RoleSchema, RoleBaseSchema, RoleCreateSchema}
