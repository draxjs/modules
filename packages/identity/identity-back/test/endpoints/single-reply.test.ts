import {mkdtempSync, rmSync} from "node:fs"
import {tmpdir} from "node:os"
import {join} from "node:path"
import Fastify from "fastify"
import {afterAll, beforeAll, beforeEach, expect, it, vi} from "vitest"
import {COMMON, CommonConfig, DraxConfig, ForbiddenError} from "@drax/common-back"

const directory = mkdtempSync(join(tmpdir(), "drax-identity-reply-"))
const app = Fastify()
let sends = 0

const cases = {
    user: ["paginate", "update", "delete", "changePassword", "changeMyPassword", "updateAvatar",
        "passwordRecoveryRequest", "recoveryPasswordComplete"],
    role: ["permissions", "all"],
    tenant: ["all"],
    session: ["paginate"],
    loginFail: ["paginate"],
}

beforeAll(async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    DraxConfig.set(CommonConfig.DbEngine, COMMON.DB_ENGINES.SQLITE)
    DraxConfig.set(CommonConfig.SqliteDbFile, join(directory, "identity.sqlite"))
    const deny = () => { throw new ForbiddenError() }
    app.addHook("onRequest", async (request: any) => {
        request.rbac = {assertPermission: deny, assertAuthenticated: deny, assertOrPermissions: deny}
    })
    // With an async onSend hook, a handler that does not return reply makes Fastify answer twice
    app.addHook("onSend", async (_request, _reply, payload) => {
        sends++
        await new Promise(resolve => setTimeout(resolve, 2))
        return payload
    })
    const controllers: Record<string, any> = {
        user: new (await import("../../src/controllers/UserController")).default(),
        role: new (await import("../../src/controllers/RoleController")).default(),
        tenant: new (await import("../../src/controllers/TenantController")).default(),
        session: new (await import("../../src/controllers/UserSessionController")).default(),
        loginFail: new (await import("../../src/controllers/UserLoginFailController")).default(),
    }
    for (const [name, methods] of Object.entries(cases)) for (const method of methods) {
        app.post(`/${name}/${method}/:id`, (req, rep) => controllers[name][method](req, rep))
    }
})

beforeEach(() => { sends = 0 })

afterAll(async () => {
    await app.close()
    rmSync(directory, {recursive: true, force: true})
    vi.restoreAllMocks()
})

it.each(Object.entries(cases).flatMap(([name, methods]) => methods.map(method => [name, method])))(
    "%s.%s answers an error only once", async (name, method) => {
        const response = await app.inject({method: "POST", url: `/${name}/${method}/1`, payload: {}})
        await new Promise(resolve => setTimeout(resolve, 5))
        expect(response.statusCode).toBeGreaterThanOrEqual(400)
        expect(sends).toBe(1)
    })
