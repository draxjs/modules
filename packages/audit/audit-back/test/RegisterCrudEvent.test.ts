import {afterAll, beforeAll, describe, expect, it} from "vitest";
import {mkdtempSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {MongoMemoryServer} from "mongodb-memory-server";
import {COMMON, CommonConfig, DraxConfig, mongoose} from "@drax/common-back";
import AuditServiceFactory from "../src/factory/services/AuditServiceFactory.js";
import RegisterCrudEvent from "../src/utils/RegisterCrudEvent.js";

const user = {id: "u1", username: "ana", role: {id: "r1", name: "Admin"}, tenant: {}, apiKey: {}};
const register = (event: any) => RegisterCrudEvent({
    action: "updated", entity: "Item", timestamp: new Date(), user, ...event
});
const changesOf = async (event: any) => JSON.parse(JSON.stringify((await register(event)).changes))
    .map(({field, old, new: value}: any) => ({field, old, new: value}));

describe.each(["mongo", "sqlite"])("RegisterCrudEvent on %s", (engine) => {
    let dir: string;
    let mongo: MongoMemoryServer | undefined;

    beforeAll(async () => {
        dir = mkdtempSync(join(tmpdir(), "drax-audit-event-"));
        (AuditServiceFactory as any).service = undefined;
        DraxConfig.set(CommonConfig.DbEngine, engine === "mongo" ? COMMON.DB_ENGINES.MONGODB : COMMON.DB_ENGINES.SQLITE);
        DraxConfig.set(CommonConfig.SqliteDbFile, join(dir, "test.db"));
        if (engine === "mongo") {
            mongo = await MongoMemoryServer.create();
            await mongoose.connect(mongo.getUri());
        }
    });

    afterAll(async () => {
        if (mongo) {
            await mongoose.disconnect();
            await mongo.stop();
        }
        rmSync(dir, {recursive: true, force: true});
    });

    it("never stores sensitive values, but shows that they changed", async () => {
        const changes = await changesOf({
            preItem: {_id: "1", secret: "old-secret", owner: {_id: "a", password: "hash", name: "Ana"}},
            postItem: {_id: "1", secret: "new-secret", owner: {_id: "b", password: "hash2", name: "Bob"}, inputTokens: 5},
        });
        expect(changes).toEqual([
            {field: "secret", old: "***", new: "***"},
            {field: "owner", old: {_id: "a", password: "***", name: "Ana"}, new: {_id: "b", password: "***", name: "Bob"}},
            {field: "inputTokens", old: undefined, new: 5},
        ]);
    });

    it("keeps an apiKey reference readable and hides an apiKey value", async () => {
        const changes = await changesOf({preItem: null, postItem: {_id: "1", apiKey: "abc", ref: {apiKey: {id: "k", name: "n"}}}});
        expect(changes.map((c: any) => c.new)).toEqual(["***", {apiKey: {id: "k", name: "n"}}]);
    });

    it("reads the fields of a Mongoose document", async () => {
        const name = `Doc${engine}`;
        const Model = mongoose.models[name] ?? mongoose.model(name, new mongoose.Schema(
            {name: String, secret: String}, {toObject: {virtuals: true}, toJSON: {virtuals: true}}));
        const changes = await changesOf({action: "created", preItem: null, postItem: new Model({name: "one", secret: "plain"})});
        expect(changes).toEqual([
            {field: "name", old: undefined, new: "one"},
            {field: "secret", old: undefined, new: "***"},
        ]);
    });

    it("keeps the timestamp of the event", async () => {
        const audit = await register({timestamp: new Date("2020-01-02T03:04:05.000Z")});
        expect(new Date(audit.createdAt).toISOString()).toBe("2020-01-02T03:04:05.000Z");
    });

    it("searches and groups by nested fields", async () => {
        await register({entity: "Searchable"});
        const service = AuditServiceFactory.instance;
        expect((await service.search("Searchable")).map(a => a.entity)).toEqual(["Searchable"]);

        const filters = [{field: "entity", operator: "eq", value: "Searchable"}] as any;
        expect(await service.groupBy({fields: ["user"], filters}))
            .toMatchObject([{user: {id: "u1", username: "ana"}, count: 1}]);
        expect((await service.groupBy({fields: ["user.username", "entity"], filters}))[0])
            .toMatchObject({"user.username": "ana", entity: "Searchable", count: 1});
    });
});
