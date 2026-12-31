import {mkdtempSync, rmSync} from "node:fs"
import {tmpdir} from "node:os"
import {join} from "node:path"
import Fastify from "fastify"
import {afterAll, beforeAll, beforeEach, expect, it, vi} from "vitest"
import {COMMON, CommonConfig, DraxConfig, ForbiddenError, UnauthorizedError} from "@drax/common-back"
import SettingRoutes from "../../src/routes/SettingRoutes"
import SettingServiceFactory from "../../src/factory/SettingServiceFactory"

const directory = mkdtempSync(join(tmpdir(), "drax-settings-access-"))
const app = Fastify()
let permissions: string[] | null = null

const status = async (key: string) => (await app.inject(`/api/settings/${key}`)).statusCode
const visibleKeys = async () => (await app.inject("/api/settings")).json().map((s: any) => s.key).sort()

beforeAll(async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    DraxConfig.set(CommonConfig.DbEngine, COMMON.DB_ENGINES.SQLITE)
    DraxConfig.set(CommonConfig.SqliteDbFile, join(directory, "settings.sqlite"))
    app.addHook("onRequest", async (request: any) => {
        request.authUser = permissions ? {username: "user"} : null
        request.rbac = {
            hasPermission: (p: string) => !!permissions?.includes(p),
            assertPermission: (p: string) => {
                if (!permissions) throw new UnauthorizedError()
                if (!permissions.includes(p)) throw new ForbiddenError()
            }
        }
    })
    // An async onSend hook exposes any handler that replies twice
    app.addHook("onSend", async (_request, _reply, payload) => {
        await new Promise(resolve => setTimeout(resolve, 1))
        return payload
    })
    await app.register(SettingRoutes)

    const base = {label: "L", category: "c", value: "v"}
    for (const setting of [
        {key: "open", type: "string", public: true},
        {key: "private", type: "string", public: false},
        {key: "undefined-public", type: "string"},
        {key: "restricted", type: "string", public: true, permission: "x:y"},
        {key: "token", type: "secret", public: false},
        {key: "open-token", type: "password", public: true},
    ]) await SettingServiceFactory().createOrUpdate({...base, ...setting} as any)
})

beforeEach(() => { permissions = null })

afterAll(async () => {
    await app.close()
    rmSync(directory, {recursive: true, force: true})
    vi.restoreAllMocks()
})

it("only exposes explicitly public settings to anonymous requests", async () => {
    expect(await visibleKeys()).toEqual(["open", "open-token"])
    expect(await status("open")).toBe(200)
    for (const key of ["private", "undefined-public", "restricted", "token"]) expect(await status(key)).toBe(401)
    expect(await status("missing")).toBe(404)
})

it("hides restricted and sensitive settings from users without permission", async () => {
    permissions = []
    expect(await visibleKeys()).toEqual(["open", "open-token", "private", "undefined-public"])
    expect(await status("restricted")).toBe(403)
    expect(await status("token")).toBe(403)

    permissions = ["setting:sensitive", "x:y"]
    expect(await status("restricted")).toBe(200)
    expect(await status("token")).toBe(200)
})

it("answers 401 or 403 when permission is missing on grouped and patch", async () => {
    const patch = async () => (await app.inject({method: "PATCH", url: "/api/settings/1", payload: {value: "x"}})).statusCode
    expect(await status("grouped")).toBe(401)
    expect(await patch()).toBe(401)
    permissions = []
    expect(await status("grouped")).toBe(403)
    expect(await patch()).toBe(403)
})

it("answers 400 when the id is invalid", async () => {
    const {InvalidIdError} = await import("@drax/common-back")
    permissions = ["setting:update"]
    const spy = vi.spyOn(SettingServiceFactory(), "updateValue").mockRejectedValueOnce(new InvalidIdError("bad"))
    const response = await app.inject({method: "PATCH", url: "/api/settings/bad", payload: {value: "x"}})
    expect(response.statusCode).toBe(400)
    spy.mockRestore()
})

it("keeps lists created with create, validates each item and refreshes the cache", async () => {
    const service = SettingServiceFactory()
    expect(await service.cacheValue("list")).toBeUndefined()
    const setting = await service.create({
        key: "list", type: "stringList", value: ["a", "b"], label: "L", category: "c", regex: "^[a-z]+$"
    })
    expect(await service.cacheValue("list")).toEqual(["a", "b"])

    await service.updateValue(setting._id, ["c", "d"], "me")
    expect(await service.cacheValue("list")).toEqual(["c", "d"])
    await expect(service.updateValue(setting._id, ["c", "1"], "me")).rejects.toMatchObject({statusCode: 422})

    await service.delete(setting._id)
    expect(await service.cacheValue("list")).toBeUndefined()
})
