import {afterAll, beforeAll, expect, it} from "vitest"
import {mongoose} from "@drax/common-back"
import {AbstractMongoRepository} from "../../src/repository/AbstractMongoRepository"
import MongoInMemory from "../setup/MongoInMemory"

const mongo = new MongoInMemory()
const Model = mongoose.model("CursorItem", new mongoose.Schema({title: String, name: String}))

class ItemRepository extends AbstractMongoRepository<any, any, any> {
    constructor() {
        super()
        this._model = Model as any
        this._searchFields = ["title"]
        this._populateFields = []
    }
}

async function titles(search: string) {
    const result: string[] = []
    for await (const item of await new ItemRepository().findCursor({search}) as any) {
        result.push(item.title)
    }
    return result
}

beforeAll(() => mongo.connect())
afterAll(() => mongo.dropAndClose())

it("findCursor searches the same fields as find, and by id", async () => {
    const phone = await Model.create({title: "phone", name: "x"})
    await Model.create({title: "tablet", name: "phone"})

    expect(await titles("phone")).toEqual(["phone"])
    expect(await titles(String(phone._id))).toEqual(["phone"])
    expect((await titles("")).length).toBe(2)
})
