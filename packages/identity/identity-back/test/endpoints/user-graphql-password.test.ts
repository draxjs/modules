import {afterAll, beforeAll, describe, expect, it} from "vitest"
import {createRequire} from "node:module"
import {fileURLToPath} from "node:url"
import {commonTypeDefs, GraphqlMerger} from "@drax/common-back"
import {identityResolvers, Rbac, UserPermissions, UserServiceFactory} from "@drax/identity-back"
import {TestSetup} from "../setup/TestSetup"

// Vitest would load the ESM build of graphql, while graphql-tools uses the CommonJS one.
const require = createRequire(import.meta.url)
const {graphql} = require("graphql")
const {makeExecutableSchema} = require("@graphql-tools/schema")

describe("GraphQL password mutations", () => {
    const testSetup = new TestSetup("sqlite")
    let schema: any
    let id: string

    beforeAll(async () => {
        await testSetup.setup()
        const typeDefs = await GraphqlMerger.mergeTypeDefs(fileURLToPath(new URL("../../src/graphql", import.meta.url)))
        schema = makeExecutableSchema({typeDefs: [commonTypeDefs, typeDefs], resolvers: identityResolvers as any, resolverValidationOptions: {requireResolversToMatchSchema: "ignore"}})
        id = String((await UserServiceFactory().create({
            name: "Target", username: "target", password: "Original123", email: "target@example.com", phone: "123456789",
            active: true, role: String(testSetup.restrictedRole._id),
        }))._id)
    })

    afterAll(async () => {
        await testSetup.dropAndClose()
    })

    const run = (source: string, permissions: string[]) => {
        const authUser = {id, username: "target"} as any
        return graphql({schema, source, contextValue: {authUser, rbac: new Rbac(authUser, {permissions} as any)}})
    }
    const change = (password: string) => `mutation { changeUserPassword(userId: "${id}", newPassword: "${password}") }`

    it("changeUserPassword requires user:changePassword, like REST", async () => {
        const denied = await run(change("Denied123"), [UserPermissions.Update])
        expect(denied.errors).toHaveLength(1)
        await expect(testSetup.login("target", "Original123")).resolves.toBeTruthy()

        const allowed = await run(change("Changed123"), [UserPermissions.ChangePassword])
        expect(allowed.errors).toBeUndefined()
        expect(allowed.data).toEqual({changeUserPassword: true})
        await expect(testSetup.login("target", "Changed123")).resolves.toBeTruthy()
    })

    it("changeOwnPassword answers the Boolean declared in the schema", async () => {
        const result = await run('mutation { changeOwnPassword(currentPassword: "Changed123", newPassword: "Own12345") }', [])
        expect(result.errors).toBeUndefined()
        expect(result.data).toEqual({changeOwnPassword: true})
    })
})
