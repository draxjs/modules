import {describe, it, beforeAll, afterAll, expect} from "vitest"
import MongoInMemory from "../setup/MongoInMemory";

describe("MockTest", function () {

    const mongoInMemory = new MongoInMemory()

    beforeAll(async () => {
        await mongoInMemory.connect()
    })

    afterAll(async () => {
        await mongoInMemory.dropAndClose()
    })

    it("connects to the in-memory Mongo", function () {
        expect(mongoInMemory.mongooseStatus).toBe(1)
        expect(mongoInMemory.serverStatus).toBe("running")
    })
})
