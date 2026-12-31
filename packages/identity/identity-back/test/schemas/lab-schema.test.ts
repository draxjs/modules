import {describe, it, beforeAll, afterAll, expect} from "vitest"
import fastJson from "fast-json-stringify"
import z from "zod"
import {UserSchema} from "../../src/schemas/UserSchema";
import TenantServiceFactory from "../../src/factory/TenantServiceFactory";
import UserServiceFactory from "../../src/factory/UserServiceFactory";
import MongoInMemory from "../setup/MongoInMemory";
import RoleMongoInitializer from "../initializers/RoleMongoInitializer";

/** Serializes like Fastify does with the response schemas generated from zod. */
function serialize(schema: z.ZodType, value: unknown) {
    const stringify = fastJson(z.toJSONSchema(schema, {target: "openapi-3.0"}) as any)
    return JSON.parse(stringify(value))
}

describe("Response schema serialization", function () {

    const mongoInMemory = new MongoInMemory()

    beforeAll(async () => {
        process.env.DRAX_DB_ENGINE = "mongo"
        await mongoInMemory.connect()
    })

    afterAll(async () => {
        await mongoInMemory.dropAndClose()
    })

    it("keeps only declared fields and supports a null or missing tenant", () => {
        const schema = z.object({
            name: z.string(),
            tenant: z.object({_id: z.string(), name: z.string()}).optional().nullable()
        })
        const tenant = {_id: "667618bfcd0dd6f880b90d82", name: "mock-tenant"}
        const row = {name: "mock-name", lastname: "mock-lastname"}

        expect(serialize(schema, {...row, tenant})).toEqual({name: "mock-name", tenant})
        expect(serialize(schema, {...row, tenant: {...tenant, createdAt: new Date()}})).toEqual({name: "mock-name", tenant})
        expect(serialize(schema, {...row, tenant: null})).toEqual({name: "mock-name", tenant: null})
        expect(serialize(schema, row)).toEqual({name: "mock-name"})
    })

    it("serializes a stored user with its role and tenant", async () => {
        const role = await RoleMongoInitializer.initAdminRole()
        const tenant = await TenantServiceFactory().create({name: "mock-tenant"})
        const created = await UserServiceFactory().create({
            name: "Mock", username: "mock", password: "Original123", email: "mock@example.com", phone: "123456789",
            active: true, role: String(role._id), tenant: String(tenant._id),
        })
        const [user] = await UserServiceFactory().search(String(created._id))

        const result = serialize(UserSchema, JSON.parse(JSON.stringify(user)))

        expect(result).toMatchObject({
            _id: String(created._id), username: "mock",
            role: {_id: String(role._id), name: role.name}, tenant: {_id: String(tenant._id), name: "mock-tenant"},
        })
        expect(result).not.toHaveProperty("password")
    })
})
