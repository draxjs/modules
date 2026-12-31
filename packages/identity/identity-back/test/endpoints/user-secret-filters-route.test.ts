import {afterAll, beforeAll, describe, expect, it} from "vitest"
import {UserServiceFactory} from "@drax/identity-back"
import {TestSetup} from "../setup/TestSetup"

describe("Filters on user secrets", () => {
    const testSetup = new TestSetup("sqlite")
    let token: string

    beforeAll(async () => {
        await testSetup.setup()
        token = (await testSetup.rootUserLogin()).accessToken
    })

    afterAll(async () => {
        await testSetup.dropAndClose()
    })

    const get = (path: string, filters: string) => testSetup.fastifyInstance.inject({
        method: "GET", url: `/api/users${path}filters=${encodeURIComponent(filters)}`, headers: {Authorization: `Bearer ${token}`},
    })

    it.each(["password;like;a", "recoveryCode;like;a", "RECOVERYCODE;like;a", "users.emailCode;like;a", "name;eq;x|password;like;a;g"])(
        "rejects %s in every listing", async (filters) => {
            const responses = await Promise.all(["?", "/export?format=JSON&", "/group-by?fields=name&"].map(path => get(path, filters)))
            expect(responses.map(response => response.statusCode)).toEqual([422, 422, 422])
        })

    it("rejects a quoted column, which only GraphQL can send", async () => {
        const filters = [{field: '"password"', operator: "like" as const, value: "a"}]
        await expect(UserServiceFactory().paginate({page: 1, limit: 5, filters})).rejects.toThrow()
    })

    it("keeps filtering by public fields", async () => {
        const response = await get("?", `username;eq;${testSetup.rootUserData.username}`)
        expect([response.statusCode, response.json().total]).toEqual([200, 1])
    })
})
