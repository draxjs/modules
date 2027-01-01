import {afterAll, beforeAll, expect, it} from "vitest"
import {mongoose, ValidationError} from "@drax/common-back"
import {AbstractMongoRepository} from "../../src/repository/AbstractMongoRepository"
import MongoInMemory from "../setup/MongoInMemory"

const mongo = new MongoInMemory()
const ObjectId = mongoose.Schema.Types.ObjectId

const Account = mongoose.model("SecretAccount", new mongoose.Schema({
    username: String,
    password: {type: String, select: false},
    recoveryCode: {type: String, select: false},
    codeExpiresAt: {type: Number, select: false},
    profile: {city: String, document: {type: String, select: false}},
    devices: [{name: String, pin: {type: String, select: false}}]
}))
const Entry = mongoose.model("SecretEntry", new mongoose.Schema({
    action: String,
    hidden: {type: String, select: false},
    amount: {type: Number, select: false},
    account: {type: ObjectId, ref: "SecretAccount"}
}))

class EntryRepository extends AbstractMongoRepository<any, any, any> {
    constructor() {
        super()
        this._model = Entry as any
    }
}

const groupBy = (...fields: string[]) => new EntryRepository().groupBy({fields})

beforeAll(async () => {
    await mongo.connect()
    const account = await Account.create({
        username: "ana", password: "HASH", recoveryCode: "RECOVERY", codeExpiresAt: 987654,
        profile: {city: "Rosario", document: "DOCUMENT"}, devices: [{name: "phone", pin: "PIN"}]
    })
    await Entry.create([
        {action: "login", hidden: "HIDDEN", amount: 5, account: account._id},
        {action: "login", hidden: "HIDDEN", amount: 5, account: account._id},
        {action: "login"}
    ])
}, 60000)
afterAll(() => mongo.dropAndClose())

it.each([[["account"]], [["account", "action"]]])("populates %j without its select: false paths", async (fields) => {
    const result = await groupBy(...fields)
    const group = result.find(item => item.account)

    expect(group).toMatchObject({count: 2, account: {username: "ana", profile: {city: "Rosario"}, devices: [{name: "phone"}]}})
    expect(JSON.stringify(result)).not.toMatch(/HASH|RECOVERY|987654|DOCUMENT|PIN/)
    expect(result.find(item => !item.account)?.count).toBe(1)
})

it("still groups by a visible path of a reference", async () => {
    const result = await groupBy("account.username")
    expect(result.find(item => item["account.username"] === "ana")?.count).toBe(2)
})

it.each([
    "hidden", "amount", "account.password", "account.codeExpiresAt",
    "account.profile", "account.profile.document", "account.devices", "account.devices.pin"
])("rejects grouping by %s", async (field) => {
    await expect(groupBy(field)).rejects.toBeInstanceOf(ValidationError)
})
