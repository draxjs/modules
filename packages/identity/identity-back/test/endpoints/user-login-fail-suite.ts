import {afterAll, beforeAll, describe, expect, it} from "vitest"
import {CreateOrUpdateRole, UserLoginFailPermissions, UserLoginFailRoutes, UserServiceFactory} from "@drax/identity-back"
import {TestSetup} from "../setup/TestSetup"

const userLoginFailSuite = (engine: "mongo" | "sqlite") => describe(`User login fail routes (${engine})`, () => {
    const testSetup = new TestSetup(engine)
    const password = "Original123"

    const createUser = async (username: string, permissions: string[]) => {
        const role = await CreateOrUpdateRole({name: `Role ${username}`, permissions, childRoles: [], readonly: false} as any)
        await UserServiceFactory().create({
            name: username, username, password, email: `${username}@example.com`, phone: "123456789",
            active: true, role: String(role._id),
        })
        await expect(testSetup.login(username, "wrong")).rejects.toThrow()
        return (await testSetup.login(username, password)).accessToken
    }

    const get = async (token: string, path = "") => {
        const response = await testSetup.fastifyInstance.inject({
            method: "GET", url: `/api/user-login-fails${path}`, headers: {Authorization: `Bearer ${token}`},
        })
        expect(response.statusCode).toBe(200)
        return response.json()
    }

    let own: string
    let all: string

    beforeAll(async () => {
        await testSetup.setup()
        testSetup.fastifyInstance.register(UserLoginFailRoutes)
        own = await createUser("viewer", [UserLoginFailPermissions.View])
        all = await createUser("auditor", [UserLoginFailPermissions.View, UserLoginFailPermissions.ViewAll])
    })

    afterAll(async () => {
        await testSetup.dropAndClose()
    })

    it("view returns only the failed logins of the session username", async () => {
        expect((await get(own)).items.map((item: any) => item.username)).toEqual(["viewer"])
        expect((await get(own, "/group-by?fields=username"))).toHaveLength(1)
    })

    it("viewAll returns every failed login", async () => {
        expect((await get(all)).items.map((item: any) => item.username).sort()).toEqual(["auditor", "viewer"])
    })
})

export {userLoginFailSuite}
