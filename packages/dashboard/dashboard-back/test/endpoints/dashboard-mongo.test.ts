import {describe} from "vitest"
import {MongoMemoryServer} from "mongodb-memory-server"
import {COMMON, CommonConfig, DraxConfig, mongoose} from "@drax/common-back"
import dashboardEndpointTests from "../setup/dashboardEndpointTests"

let server: MongoMemoryServer

describe("dashboard endpoints on Mongo", () => {
    dashboardEndpointTests(async () => {
        DraxConfig.set(CommonConfig.DbEngine, COMMON.DB_ENGINES.MONGODB)
        server = await MongoMemoryServer.create()
        await mongoose.connect(server.getUri())
    }, async () => {
        await mongoose.disconnect()
        await server?.stop()
    })
})
