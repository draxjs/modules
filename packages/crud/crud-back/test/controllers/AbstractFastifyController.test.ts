import {beforeEach, describe, expect, it, vi} from "vitest"
import {AbstractFastifyController} from "../../src/controllers/AbstractFastifyController"

const permission = {
    View: "item:view", Create: "item:create", Update: "item:update", Delete: "item:delete",
    Manage: "item:manage", ViewAll: "item:viewAll"
}

const service = {
    findById: vi.fn(async (id: string) => ({_id: id})),
    findByIds: vi.fn(async (ids: string[], _filters?: any[]) => ids.map(_id => ({_id}))),
    update: vi.fn(async (_id: string, data: any) => ({_id, ...data})),
    updatePartial: vi.fn(async (_id: string, data: any) => ({_id, ...data})),
    groupBy: vi.fn(async (_options: any) => []),
    delete: vi.fn(async (_id: string) => true),
    findBy: vi.fn(async (..._args: any[]) => []),
    findOneBy: vi.fn(async (..._args: any[]) => null),
}

class ItemController extends AbstractFastifyController<any, any, any> {
    constructor() {
        super(service as any, permission as any)
        this.tenantFilter = true
        this.userFilter = true
    }
}

function request(data: any = {}, permissions: string[] = []) {
    return {
        params: {}, query: {}, body: {}, headers: {},
        rbac: {
            userId: "u1", tenantId: "t1", hasTenant: true,
            assertPermission: () => true,
            hasSomePermission: (required: string[]) => required.some(p => permissions.includes(p)),
        },
        ...data,
    } as any
}

const reply = {code() { return this }, status() { return this }, send: (value: any) => value} as any

const tenant = {field: "tenant", operator: "eq", value: "t1"}
const user = {field: "user", operator: "eq", value: "u1"}

describe("AbstractFastifyController", () => {
    beforeEach(() => vi.clearAllMocks())

    it("findByIds applies tenant, user and preRead filters", async () => {
        const own = {field: "status", operator: "eq", value: "active"}
        class Controller extends ItemController {
            async preRead(_request: any, filters: any[]) { return [...filters, own] }
        }
        await new Controller().findByIds(request({params: {ids: "1,2"}}), reply)
        expect(service.findByIds).toHaveBeenCalledWith(["1", "2"], [tenant, user, own])
    })

    it("findByIds with ViewAll skips the user filter but keeps the tenant one", async () => {
        await new ItemController().findByIds(request({params: {ids: "1"}}, ["item:viewAll"]), reply)
        expect(service.findByIds).toHaveBeenCalledWith(["1"], [tenant])
    })

    it.each([["update", "preUpdate"], ["updatePartial", "preUpdatePartial"]] as const)(
        "%s uses the payload returned by %s, or the mutated one", async (method, hook) => {
            const controller: any = new ItemController()
            const data = () => request({params: {id: "1"}, body: {name: "a"}})

            controller[hook] = async (_request: any, payload: any) => ({...payload, name: "returned"})
            await controller[method](data(), reply)
            expect(service[method]).toHaveBeenLastCalledWith("1", {name: "returned"})

            controller[hook] = async (_request: any, payload: any) => { payload.name = "mutated" }
            await controller[method](data(), reply)
            expect(service[method]).toHaveBeenLastCalledWith("1", {name: "mutated"})
        })

    it.each(["brand,title", ["brand,title"], ["brand", "title"]])("groupBy accepts fields as %j", async (fields) => {
        await new ItemController().groupBy(request({query: {fields}}), reply)
        expect(service.groupBy.mock.lastCall![0].fields).toEqual(["brand", "title"])
    })

    const recordingReply = () => {
        const sent: any[] = []
        const reply: any = {
            statusCode: 200, sent,
            status(code: number) { reply.statusCode = code; return reply },
            send(body: any) { sent.push([reply.statusCode, body]); return reply },
        }
        return reply
    }

    it.each([["update", "preUpdate"], ["updatePartial", "preUpdatePartial"], ["delete", "preDelete"]] as const)(
        "%s stops at a missing record", async (method, hook) => {
            service.findById.mockResolvedValueOnce(null as any)
            const controller: any = new ItemController()
            controller[hook] = vi.fn()
            const reply = recordingReply()
            await controller[method](request({params: {id: "missing"}}), reply)

            expect(reply.sent).toEqual([[404, expect.objectContaining({error: "NotFoundError"})]])
            expect(controller[hook]).not.toHaveBeenCalled()
            expect(service[method]).not.toHaveBeenCalled()
        })

    it.each(["update", "updatePartial", "delete", "findById", "findByIds", "findBy", "findOneBy"] as const)(
        "%s stops when the route params are missing", async (method) => {
            const reply = recordingReply()
            await (new ItemController() as any)[method](request(), reply)

            expect(reply.sent).toEqual([[400, expect.objectContaining({error: "BadRequestError"})]])
            expect(service.findById).not.toHaveBeenCalled()
            expect(service[method]).not.toHaveBeenCalled()
        })
})
