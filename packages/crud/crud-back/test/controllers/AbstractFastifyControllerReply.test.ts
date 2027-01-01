import Fastify from "fastify"
import {afterAll, beforeAll, beforeEach, expect, it, vi} from "vitest"
import {ForbiddenError} from "@drax/common-back"
import {AbstractFastifyController} from "../../src/controllers/AbstractFastifyController"

const permission = {View: "view", Create: "create", Update: "update", Delete: "delete", Manage: "manage"}
const service = {findById: async (id: string) => ({_id: id}), delete: async () => true}

class ItemController extends AbstractFastifyController<any, any, any> {
    constructor() {
        super(service as any, permission as any)
    }
}

class InheritedController extends ItemController {
    async findById(request: any, reply: any) {
        return await super.findById(request, reply)
    }
}

const methods = [
    "create", "update", "updatePartial", "delete", "findById", "findByIds", "find", "findOne",
    "findBy", "findOneBy", "search", "paginate", "export", "import", "groupBy",
] as const

const app = Fastify()
let allowed = false
let sends = 0

beforeAll(async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    app.addHook("onRequest", async (request: any) => {
        request.rbac = {
            assertPermission: () => { if (!allowed) throw new ForbiddenError() },
            hasSomePermission: () => true,
        }
    })
    // With an async onSend hook, a handler that does not return reply makes Fastify answer twice
    app.addHook("onSend", async (_request, _reply, payload) => {
        sends++
        await new Promise(resolve => setTimeout(resolve, 2))
        return payload
    })
    const controller: any = new ItemController()
    for (const method of methods) app.get(`/${method}/:id`, (req, rep) => controller[method](req, rep))
    const inherited = new InheritedController()
    app.get("/inherited/:id", (req, rep) => inherited.findById(req, rep))
})

beforeEach(() => {
    allowed = false
    sends = 0
})

afterAll(async () => {
    await app.close()
    vi.restoreAllMocks()
})

it.each([...methods, "inherited"])("%s answers an error only once", async (method) => {
    const response = await app.inject(`/${method}/1`)
    await new Promise(resolve => setTimeout(resolve, 5))
    expect(response.statusCode).toBe(403)
    expect(response.json()).toMatchObject({error: "ForbiddenError"})
    expect(sends).toBe(1)
})

it("delete answers a success only once", async () => {
    allowed = true
    const response = await app.inject("/delete/1")
    await new Promise(resolve => setTimeout(resolve, 5))
    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({id: "1", deleted: true})
    expect(sends).toBe(1)
})
