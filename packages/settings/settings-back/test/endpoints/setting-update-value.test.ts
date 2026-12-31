import {mkdtempSync, rmSync} from "node:fs"
import {tmpdir} from "node:os"
import {join} from "node:path"
import Fastify from "fastify"
import {afterAll, beforeAll, expect, it, vi} from "vitest"
import {COMMON, CommonConfig, DraxConfig} from "@drax/common-back"
import SettingRoutes from "../../src/routes/SettingRoutes"
import SettingServiceFactory from "../../src/factory/SettingServiceFactory"

const directory = mkdtempSync(join(tmpdir(), "drax-settings-"))
const app = Fastify()
const patch = (id: string, value: string) => app.inject({method: "PATCH", url: `/api/settings/${id}`, payload: {value}})

beforeAll(async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    DraxConfig.set(CommonConfig.DbEngine, COMMON.DB_ENGINES.SQLITE)
    DraxConfig.set(CommonConfig.SqliteDbFile, join(directory, "settings.sqlite"))
    app.addHook("onRequest", async (request: any) => {
        request.rbac = {assertPermission: () => undefined}
        request.authUser = {username: "admin"}
    })
    await app.register(SettingRoutes)
})

afterAll(async () => {
    await app.close()
    rmSync(directory, {recursive: true, force: true})
    vi.restoreAllMocks()
})

it("answers 404 when the setting does not exist", async () => {
    const response = await patch("missing-id", "x")
    expect(response.statusCode).toBe(404)
    expect(response.json()).toEqual({error: "Not found"})
})

it("still updates an existing setting and validates its regex", async () => {
    const setting = await SettingServiceFactory().create({
        key: "color", value: "red", label: "Color", category: "ui", type: "string", options: [], regex: "^[a-z]+$"
    } as any)

    const updated = await patch(setting._id, "blue")
    expect(updated.statusCode).toBe(200)
    expect(updated.json()).toMatchObject({value: "blue", updatedBy: "by admin"})
    expect((await patch(setting._id, "123")).statusCode).toBe(422)
})
