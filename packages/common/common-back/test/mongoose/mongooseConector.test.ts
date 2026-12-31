import {afterEach, expect, test, vi} from "vitest"
import mongoose from "mongoose"
import {MongooseConector} from "../../src/mongoose/MongooseConector"

const URI = "mongodb://127.0.0.1:27017/test"
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

afterEach(() => {
    mongoose.connection.removeAllListeners()
    vi.restoreAllMocks()
})

test("retries after a failed first connection", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    const connect = vi.spyOn(mongoose, "connect")
        .mockRejectedValueOnce(new Error("down"))
        .mockRejectedValueOnce(new Error("down"))
        .mockResolvedValue(mongoose)

    await new MongooseConector(URI, {}, 10).connect()
    await wait(80)

    expect(connect).toHaveBeenCalledTimes(3)
    expect(connect).toHaveBeenLastCalledWith(URI, {})
})

test("a failure reported by several events is retried once", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    vi.spyOn(console, "warn").mockImplementation(() => undefined)
    const connect = vi.spyOn(mongoose, "connect").mockImplementationOnce(async () => {
        mongoose.connection.emit("disconnected")
        mongoose.connection.emit("error", new Error("down"))
        throw new Error("down")
    }).mockResolvedValue(mongoose)

    await new MongooseConector(URI, {}, 10).connect()
    await wait(60)

    expect(connect).toHaveBeenCalledTimes(2)
})

test("does not reconnect after disconnect()", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined)
    const connect = vi.spyOn(mongoose, "connect").mockResolvedValue(mongoose)
    vi.spyOn(mongoose, "disconnect").mockImplementation(async () => {
        mongoose.connection.emit("disconnected")
    })
    const conector = new MongooseConector(URI, {}, 10)
    await conector.connect()
    await conector.disconnect()
    await wait(40)
    expect(connect).toHaveBeenCalledTimes(1)

    await conector.connect()
    mongoose.connection.emit("disconnected")
    await wait(40)
    expect(connect).toHaveBeenCalledTimes(3)
})
