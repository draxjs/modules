import { object, string, boolean, record, any, iso } from "zod"

const TenantBaseSchema = object({
    name: string({ error: "validation.required" })
        .min(1, "validation.required"),
        //.regex(/^[A-Z]/, "validation.startWithUpperCase"),
    active: boolean().optional().default(true),
})


const TenantSchema = TenantBaseSchema.extend({
    _id: string(),
    active: boolean(),
    id: string().optional(),
    custom: record(string(), any()).optional(),
    createdAt: iso.datetime().optional(),
    updatedAt: iso.datetime().optional()
});



export {
    TenantSchema,
    TenantBaseSchema
}
