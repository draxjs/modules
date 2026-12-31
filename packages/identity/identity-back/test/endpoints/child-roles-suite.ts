import {afterAll, beforeAll, describe, expect, it} from "vitest"
import {CreateOrUpdateRole, identityResolvers, Rbac, RoleServiceFactory, UserServiceFactory} from "@drax/identity-back"
import {TestSetup} from "../setup/TestSetup"

/** Shared by both engines: each one populates role.childRoles in its own way. */
function childRolesSuite(engine: "mongo" | "sqlite") {
    describe(`childRoles limits which users can be managed (${engine})`, () => {
        const testSetup = new TestSetup(engine)
        const password = "Original123"
        const resolvers = identityResolvers as any
        const roles: Record<string, any> = {}
        const tokens: Record<string, string> = {}
        let sequence = 0

        const userData = (role: any, username = `user${++sequence}`) => ({
            name: username, username, password, email: `${username.toLowerCase()}@example.com`, phone: "123456789",
            active: true, role: String(role._id),
        })
        const createUser = (role: any, username?: string) => UserServiceFactory().create(userData(role, username))

        const request = (method: "PUT" | "DELETE" | "POST" | "GET", url: string, token: string, payload?: object) =>
            testSetup.fastifyInstance.inject({method, url, payload, headers: {Authorization: `Bearer ${token}`}})

        const roleOf = async (user: any) => String((await UserServiceFactory().findById(String(user._id))).role._id)

        beforeAll(async () => {
            await testSetup.setup()
            roles.admin = testSetup.adminRole
            roles.operator = await CreateOrUpdateRole({name: "Operator", permissions: [], childRoles: [], readonly: false} as any)
            roles.supervisor = await CreateOrUpdateRole({
                name: "Supervisor", permissions: roles.admin.permissions, childRoles: ["Operator"], readonly: false,
            } as any)
            roles.supervisor = await RoleServiceFactory().findById(String(roles.supervisor._id))
            await createUser(roles.supervisor, "supervisor")
            tokens.supervisor = (await testSetup.login("supervisor", password)).accessToken
            tokens.root = (await testSetup.rootUserLogin()).accessToken
        })

        afterAll(async () => {
            await testSetup.dropAndClose()
        })

        it("REST rejects creating or assigning a role outside childRoles", async () => {
            const created = await request("POST", "/api/users", tokens.supervisor, userData(roles.admin, "escalated"))
            const operator = await createUser(roles.operator)
            const promoted = await request("PUT", `/api/users/${operator._id}`, tokens.supervisor, {role: String(roles.admin._id)})

            expect([created.statusCode, promoted.statusCode]).toEqual([403, 403])
            expect(await UserServiceFactory().findByUsername("escalated")).toBeFalsy()
            expect(await roleOf(operator)).toBe(String(roles.operator._id))
        })

        it("REST rejects managing a user whose role is outside childRoles", async () => {
            const admin = await createUser(roles.admin)
            const update = await request("PUT", `/api/users/${admin._id}`, tokens.supervisor, {name: "Changed"})
            const demote = await request("PUT", `/api/users/${admin._id}`, tokens.supervisor, {role: String(roles.operator._id)})
            const change = await request("POST", `/api/users/password/change/${admin._id}`, tokens.supervisor, {newPassword: "Changed123"})
            const remove = await request("DELETE", `/api/users/${admin._id}`, tokens.supervisor)

            expect([update, demote, change, remove].map(r => r.statusCode)).toEqual([403, 403, 403, 403])
            expect(await roleOf(admin)).toBe(String(roles.admin._id))
            await expect(testSetup.login(admin.username, password)).resolves.toBeTruthy()
        })

        it("REST allows managing users with a child role", async () => {
            const created = await request("POST", "/api/users", tokens.supervisor, userData(roles.operator))
            expect(created.statusCode).toBe(200)
            const id = created.json()._id
            const statuses = [
                await request("PUT", `/api/users/${id}`, tokens.supervisor, {name: "Changed", role: String(roles.operator._id)}),
                await request("POST", `/api/users/password/change/${id}`, tokens.supervisor, {newPassword: "Changed123"}),
                await request("DELETE", `/api/users/${id}`, tokens.supervisor),
            ].map(r => r.statusCode)
            expect(statuses).toEqual([200, 200, 200])
        })

        it("REST does not limit a role without childRoles", async () => {
            const user = await createUser(roles.admin)
            const update = await request("PUT", `/api/users/${user._id}`, tokens.root, {role: String(roles.operator._id)})
            expect(update.statusCode).toBe(200)
            expect(await roleOf(user)).toBe(String(roles.operator._id))
        })

        it("REST lists only the child roles", async () => {
            const list = await request("GET", "/api/roles/all", tokens.supervisor)
            expect(list.json().map((role: any) => role.name)).toEqual(["Operator"])
        })

        const context = (role: any) => ({rbac: new Rbac({id: "session", username: "session", roleId: String(role._id)} as any, role)})

        it("GraphQL applies the same limits", async () => {
            const admin = await createUser(roles.admin)
            const operator = await createUser(roles.operator)
            const ctx = context(roles.supervisor)
            const {createUser: create, updateUser, changeUserPassword, deleteUser} = resolvers.Mutation

            for (const operation of [
                () => create(null, {input: userData(roles.admin)}, ctx),
                () => updateUser(null, {id: String(operator._id), input: {role: String(roles.admin._id)}}, ctx),
                () => updateUser(null, {id: String(admin._id), input: {name: "Changed"}}, ctx),
                () => changeUserPassword(null, {userId: String(admin._id), newPassword: "Changed123"}, ctx),
                () => deleteUser(null, {id: String(admin._id)}, ctx),
            ]) {
                await expect(operation()).rejects.toThrow("Forbidden")
            }
            await expect(create(null, {input: userData(roles.operator)}, ctx)).resolves.toBeTruthy()
            await expect(updateUser(null, {id: String(operator._id), input: {name: "Changed"}}, ctx)).resolves.toBeTruthy()
            await expect(deleteUser(null, {id: String(admin._id)}, context(roles.admin))).resolves.toBeTruthy()
        })

        it("GraphQL lists only the child roles", async () => {
            const list = await resolvers.Query.fetchRole(null, {}, context(roles.supervisor))
            expect(list.map((role: any) => role.name)).toEqual(["Operator"])
        })
    })
}

export {childRolesSuite}
