import {mkdtempSync, rmSync} from "node:fs"
import {tmpdir} from "node:os"
import {join} from "node:path"
import Fastify from "fastify"
import {afterAll, beforeAll, expect, it} from "vitest"
import {COMMON, CommonConfig, DraxConfig} from "@drax/common-back"
import {CrudEventEmitter} from "@drax/crud-back"
import SettingRoutes from "../../src/routes/SettingRoutes"
import SettingServiceFactory from "../../src/factory/SettingServiceFactory"

const directory = mkdtempSync(join(tmpdir(), "drax-settings-audit-"))
const app = Fastify()
const events: any[] = []

beforeAll(async () => {
    DraxConfig.set(CommonConfig.DbEngine, COMMON.DB_ENGINES.SQLITE)
    DraxConfig.set(CommonConfig.SqliteDbFile, join(directory, "settings.sqlite"))
    CrudEventEmitter.getInstance().on("crud:event", event => events.push(event))
    app.addHook("onRequest", async (request: any) => {
        request.authUser = {username: "ana"}
        request.rbac = {assertPermission: () => undefined, userId: "u1", username: "ana"}
    })
    await app.register(SettingRoutes)
})

afterAll(async () => {
    await app.close()
    rmSync(directory, {recursive: true, force: true})
})

const update = async (type: string, value: string) => {
    const setting = await SettingServiceFactory().create({
        key: type, value: "old", label: "L", category: "c", type, options: []
    } as any)
    const response = await app.inject({method: "PATCH", url: `/api/settings/${setting._id}`, payload: {value}})
    expect(response.statusCode).toBe(200)
    return events.at(-1)
}

it("emits an event with the previous and the new value", async () => {
    expect(await update("string", "new")).toMatchObject({
        action: "updated", entity: "Setting", user: {id: "u1", username: "ana"},
        preItem: {key: "string", value: "old"}, postItem: {key: "string", value: "new"}
    })
})

it("tells that a secret changed without sending its value", async () => {
    const event = await update("secret", "new")
    expect(event.preItem.value).toBe("***")
    expect(event.postItem.value).toBe("*** (changed)")
    expect(JSON.stringify(event)).not.toMatch(/"(old|new)"/)
})
