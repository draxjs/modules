import Fastify, {type FastifyInstance} from "fastify"
import {afterAll, beforeAll, expect, it, vi} from "vitest"
import DashboardRoutes from "../../src/routes/DashboardRoutes"

const card = (overrides: any = {}) => ({
    entity: "User", type: "groupBy", title: "Card", filters: [],
    layout: {cols: 12, sm: 12, md: 6, lg: 6, height: 400, cardVariant: "outlined"},
    groupBy: {fields: ["role"], dateFormat: "day", render: "pie"},
    paginate: {columns: [], orderBy: "", order: ""},
    ...overrides
})

//Mismos casos para cada motor, con la validacion por defecto de Fastify
function dashboardEndpointTests(connect: () => Promise<void>, disconnect: () => Promise<void>) {
    let app: FastifyInstance

    const create = (identifier: string, cards: any[]) => app.inject({
        method: "POST", url: "/api/dashboard", payload: {identifier, title: identifier, cards}
    })

    beforeAll(async () => {
        vi.spyOn(console, "error").mockImplementation(() => undefined)
        await connect()
        app = Fastify()
        app.addHook("onRequest", async (request: any) => {
            request.rbac = {assertPermission: () => undefined, hasSomePermission: () => true}
        })
        await app.register(DashboardRoutes)
        await app.ready()
    }, 60000)

    afterAll(async () => {
        await app?.close()
        await disconnect()
        vi.restoreAllMocks()
    })

    it("creates, updates and finds a dashboard by its identifier", async () => {
        const created = await create("sales", [card()])
        expect(created.statusCode).toBe(200)

        const updated = await app.inject({
            method: "PUT", url: `/api/dashboard/${created.json()._id}`,
            payload: {...created.json(), title: "New title"}
        })
        expect(updated.statusCode).toBe(200)
        expect(updated.json()).toMatchObject({identifier: "sales", title: "New title"})

        const found = await app.inject("/api/dashboard/find-one?filters=identifier;eq;sales")
        expect(found.json()).toMatchObject({_id: created.json()._id, title: "New title"})
    })

    it.each([["asc"], ["desc"], [""], [null]])("accepts %j as paginate order", async (order) => {
        const paginate = {columns: ["name"], orderBy: "name", order}
        const response = await create(`order-${order}`, [card({type: "paginate", paginate})])
        expect(response.statusCode).toBe(200)
        expect(response.json().cards[0].paginate.orderBy).toBe("name")
    })

    it("rejects an unknown paginate order", async () => {
        const response = await create("bad-order", [card({paginate: {columns: [], order: "up"}})])
        expect([400, 422]).toContain(response.statusCode)
    })

    it.each([[""], [null], [undefined]])("accepts an empty filter with value %j", async (value) => {
        const response = await create(`empty-${value}`, [card({filters: [{field: "role", operator: "empty", value}]})])
        expect(response.statusCode).toBe(200)
        expect(response.json().cards[0].filters[0]).toMatchObject({field: "role", operator: "empty"})
    })
}

export default dashboardEndpointTests
