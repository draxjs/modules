import {afterAll, beforeAll, describe, expect, it, vi} from "vitest"
import {identityResolvers, Rbac, TenantServiceFactory, UserServiceFactory} from "@drax/identity-back"
import {EmailTransportServiceFactory} from "@drax/email-back"
import {TestSetup} from "../setup/TestSetup"

describe("User tenant isolation", () => {
    const testSetup = new TestSetup("sqlite")
    const password = "Original123"
    const users: Record<string, any> = {}
    let tenantToken: string
    let rootToken: string

    const createUser = (username: string, tenant?: string) => UserServiceFactory().create({
        name: username, username, password, email: `${username.toLowerCase()}@example.com`, phone: "123456789",
        active: true, role: String(testSetup.adminRole._id), tenant,
    })

    const request = (method: "PUT" | "DELETE" | "POST", url: string, token: string, payload?: object) =>
        testSetup.fastifyInstance.inject({method, url, payload, headers: {Authorization: `Bearer ${token}`}})

    beforeAll(async () => {
        await testSetup.setup()
        const tenantA = await TenantServiceFactory().create({name: "TenantA"})
        const tenantB = await TenantServiceFactory().create({name: "TenantB"})
        users.admin = await createUser("adminA", String(tenantA._id))
        users.same = await createUser("userA", String(tenantA._id))
        users.other = await createUser("userB", String(tenantB._id))
        users.global = await createUser("userGlobal")
        tenantToken = (await testSetup.login("adminA", password)).accessToken
        rootToken = (await testSetup.rootUserLogin()).accessToken
    })

    afterAll(async () => {
        await testSetup.dropAndClose()
    })

    it.each(["other", "global"])("rejects managing a user outside the session tenant: %s", async (key) => {
        const {_id, username} = users[key]
        const update = await request("PUT", `/api/users/${_id}`, tenantToken, {name: "Changed"})
        const change = await request("POST", `/api/users/password/change/${_id}`, tenantToken, {newPassword: "Changed123"})
        const remove = await request("DELETE", `/api/users/${_id}`, tenantToken)

        expect([update.statusCode, change.statusCode, remove.statusCode]).toEqual([401, 401, 401])
        const stored = await UserServiceFactory().findById(_id)
        expect(stored.name).toBe(username)
        expect(String(stored.tenant?._id)).toBe(String(users[key].tenant?._id))
        await expect(testSetup.login(username, password)).resolves.toBeTruthy()
    })

    it("allows managing a user of the session tenant", async () => {
        const {_id, username} = users.same
        expect((await request("PUT", `/api/users/${_id}`, tenantToken, {name: "Changed"})).statusCode).toBe(200)
        expect((await request("POST", `/api/users/password/change/${_id}`, tenantToken, {newPassword: "Changed123"})).statusCode).toBe(200)
        await expect(testSetup.login(username, "Changed123")).resolves.toBeTruthy()
        expect((await request("DELETE", `/api/users/${_id}`, tenantToken)).statusCode).toBe(200)
    })

    it("allows a session without tenant to manage any user", async () => {
        const {_id} = users.other
        expect((await request("PUT", `/api/users/${_id}`, rootToken, {name: "Changed"})).statusCode).toBe(200)
        expect((await request("POST", `/api/users/password/change/${_id}`, rootToken, {newPassword: "Changed123"})).statusCode).toBe(200)
        expect((await request("DELETE", `/api/users/${_id}`, rootToken)).statusCode).toBe(200)
    })

    describe("GraphQL", () => {
        const resolvers = identityResolvers as any
        const context = (tenantId?: string) => ({rbac: new Rbac(
            {id: "session-user", username: "session", roleId: String(testSetup.adminRole._id), tenantId}, testSetup.adminRole)})
        const operations = (id: string, ctx: object) => [
            () => resolvers.Query.findUserById(null, {id}, ctx),
            () => resolvers.Mutation.updateUser(null, {id, input: {name: "Changed"}}, ctx),
            () => resolvers.Mutation.changeUserPassword(null, {userId: id, newPassword: "Changed123"}, ctx),
            () => resolvers.Mutation.deleteUser(null, {id}, ctx),
        ]
        let tenantA: string
        let targets: Record<string, any>

        beforeAll(async () => {
            tenantA = String((await TenantServiceFactory().create({name: "GraphqlA"}))._id)
            const tenantB = String((await TenantServiceFactory().create({name: "GraphqlB"}))._id)
            targets = {
                same: await createUser("gqlSame", tenantA),
                other: await createUser("gqlOther", tenantB),
                global: await createUser("gqlGlobal"),
            }
        })

        it.each(["other", "global"])("rejects a user outside the session tenant: %s", async (key) => {
            const {_id, username} = targets[key]
            for (const operation of operations(String(_id), context(tenantA))) {
                await expect(operation()).rejects.toThrow("UNAUTHORIZED")
            }
            expect((await UserServiceFactory().findById(_id)).name).toBe(username)
            await expect(testSetup.login(username, password)).resolves.toBeTruthy()
        })

        it("allows the session tenant, and any user without a session tenant", async () => {
            for (const [key, tenantId] of [["same", tenantA], ["other", undefined]] as const) {
                for (const operation of operations(String(targets[key]._id), context(tenantId))) {
                    await expect(operation()).resolves.toBeTruthy()
                }
            }
        })
    })

    it("does not log the password recovery code", async () => {
        const code = "secret-recovery-code"
        const spies = [
            vi.spyOn(UserServiceFactory(), "recoveryCode").mockResolvedValue(code),
            vi.spyOn(EmailTransportServiceFactory, "instance", "get").mockReturnValue({sendEmail: async () => {}} as any),
        ]
        const logs = (["log", "info", "warn", "error"] as const).map(level => vi.spyOn(console, level))
        try {
            const response = await testSetup.fastifyInstance.inject({
                method: "POST", url: "/api/users/password/recovery/request", payload: {email: "userglobal@example.com"},
            })
            expect(response.statusCode).toBe(200)
            expect(spies[0]).toHaveBeenCalled()
            expect(JSON.stringify(logs.flatMap(spy => spy.mock.calls))).not.toContain(code)
        } finally {
            [...spies, ...logs].forEach(spy => spy.mockRestore())
        }
    })
})
