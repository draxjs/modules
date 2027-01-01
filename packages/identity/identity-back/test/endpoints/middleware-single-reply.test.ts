import {mkdtempSync, rmSync} from "node:fs"
import {tmpdir} from "node:os"
import {join} from "node:path"
import Fastify from "fastify"
import {afterAll, beforeAll, beforeEach, expect, it, vi} from "vitest"
import {COMMON, CommonConfig, DraxConfig, ForbiddenError, UnauthorizedError} from "@drax/common-back"
import apiKeyMiddleware from "../../src/middleware/apiKeyMiddleware"
import rbacMiddleware from "../../src/middleware/rbacMiddleware"
import UserApiKeyServiceFactory from "../../src/factory/UserApiKeyServiceFactory"
import RoleServiceFactory from "../../src/factory/RoleServiceFactory"
import TenantController from "../../src/controllers/TenantController"

const directory = mkdtempSync(join(tmpdir(), "drax-identity-middleware-"))
const handler = vi.fn(async () => ({reached: true}))
const user = {_id: "u1", username: "user", active: true, role: {_id: "r1", name: "Role"}}
const keys: Record<string, any> = {
    "bad-ipv4": {_id: "k1", ipv4: ["10.0.0.1"], user},
    "bad-ipv6": {_id: "k2", ipv6: ["::9"], user},
    inactive: {_id: "k3", user: {...user, active: false}},
    valid: {_id: "k4", ipv4: ["127.0.0.1"], user},
}
let app: ReturnType<typeof Fastify>
let sends = 0

function buildApp(...hooks: any[]) {
    app = Fastify()
    for (const hook of hooks) app.addHook("onRequest", hook)
    // With an async onSend hook, a rejected request must neither reach the handler nor be answered twice
    app.addHook("onSend", async (_request, _reply, payload) => {
        sends++
        await new Promise(resolve => setTimeout(resolve, 2))
        return payload
    })
    app.get("/", handler)
}

async function get(url: string, headers = {}) {
    const response = await app.inject({url, headers})
    await new Promise(resolve => setTimeout(resolve, 10))
    return response
}

beforeAll(() => {
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    DraxConfig.set(CommonConfig.DbEngine, COMMON.DB_ENGINES.SQLITE)
    DraxConfig.set(CommonConfig.SqliteDbFile, join(directory, "identity.sqlite"))
    vi.spyOn(UserApiKeyServiceFactory(), "findBySecret").mockImplementation(async (secret: string) => {
        if (secret === "broken") throw new Error("db down")
        return keys[secret]
    })
    vi.spyOn(RoleServiceFactory(), "findById").mockRejectedValue(new Error("db down"))
})

beforeEach(() => {
    sends = 0
    handler.mockClear()
})

afterAll(() => {
    rmSync(directory, {recursive: true, force: true})
    vi.restoreAllMocks()
})

it.each([["bad-ipv4", 401], ["bad-ipv6", 401], ["inactive", 401], ["broken", 500]])(
    "apiKeyMiddleware stops a request with a %s key", async (key, status) => {
        buildApp(apiKeyMiddleware)
        const response = await get("/", {"x-api-key": key})
        expect(handler).not.toHaveBeenCalled()
        expect(response.statusCode).toBe(status)
        expect(sends).toBe(1)
        await app.close()
    })

it.each([["with a valid key", {"x-api-key": "valid"}], ["without key", {}]])(
    "apiKeyMiddleware lets through a request %s", async (_name, headers) => {
        buildApp(apiKeyMiddleware)
        expect((await get("/", headers)).json()).toEqual({reached: true})
        expect(sends).toBe(1)
        await app.close()
    })

it("rbacMiddleware stops the request when the role cannot be loaded", async () => {
    buildApp(async (request: any) => { request.authUser = {id: "u1", roleId: "r1"} }, rbacMiddleware)
    const response = await get("/")
    expect(handler).not.toHaveBeenCalled()
    expect(response.statusCode).toBe(500)
    expect(sends).toBe(1)
    await app.close()
})

it.each([[ForbiddenError, 403], [UnauthorizedError, 401]])(
    "TenantController.all answers %o with %i", async (ErrorClass, status) => {
        buildApp(async (request: any) => {
            request.rbac = {assertPermission: () => { throw new ErrorClass() }}
        })
        const controller = new TenantController()
        app.get("/tenants", (request, reply) => controller.all(request, reply))
        const response = await get("/tenants")
        expect(response.statusCode).toBe(status)
        expect(sends).toBe(1)
        await app.close()
    })
