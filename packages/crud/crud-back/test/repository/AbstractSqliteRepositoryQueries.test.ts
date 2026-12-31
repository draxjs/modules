import {describe, test} from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {AbstractSqliteRepository} from "../../src/index.js";
import type {SqliteTableField} from "@drax/common-back";

const column = (name: string): SqliteTableField => ({name, type: "TEXT", unique: false, primary: false});

class BrandRepository extends AbstractSqliteRepository<any, any, any> {
    protected tableName: string = "Brand";
    protected populateFields = [];
    protected tableFields: SqliteTableField[] = [column("name")];
}

class ItemRepository extends AbstractSqliteRepository<any, any, any> {
    protected tableName: string = "Item";
    protected searchFields: string[] = ["title"];
    protected populateFields = [
        {field: "brand", table: "Brand", identifier: "_id"},
        {field: "brands", table: "Brand", identifier: "_id"}
    ];
    protected tableFields: SqliteTableField[] = ["title", "tenant", "brand", "brands"].map(column);
}

function setup() {
    const file = `/tmp/${randomUUID()}.db`;
    const brands = new BrandRepository(file);
    const items = new ItemRepository(file);
    brands.build();
    items.build();
    return {brands, items};
}

const tenantA = [{field: "tenant", operator: "eq" as const, value: "a"}];

describe("AbstractSqliteRepository queries", () => {
    test("findByIds finds by identifier and applies filters", async () => {
        const {items} = setup();
        const a = await items.create({title: "one", tenant: "a"});
        const b = await items.create({title: "two", tenant: "b"});

        assert.equal((await items.findByIds([a._id, b._id]))!.length, 2);
        assert.deepEqual((await items.findByIds([a._id, b._id], tenantA))!.map(i => i._id), [a._id]);
    });

    test("search applies filters", async () => {
        const {items} = setup();
        await items.create({title: "phone", tenant: "a"});
        await items.create({title: "phone", tenant: "b"});

        assert.deepEqual((await items.search("phone", 10, tenantA)).map(i => i.tenant), ["a"]);
        assert.deepEqual((await items.search("", 10, tenantA)).map(i => i.tenant), ["a"]);
    });

    test("find and findBy without limit return every record", async () => {
        const {items} = setup();
        for (let i = 0; i < 8; i++) {
            await items.create({title: "phone", tenant: "a"});
        }

        assert.equal((await items.find({})).length, 8);
        assert.equal((await items.find({limit: 0})).length, 8);
        assert.equal((await items.find({limit: 3})).length, 3);
        assert.equal((await items.findBy("tenant", "a"))!.length, 8);
    });

    test("populates single and multiple references", async () => {
        const {brands, items} = setup();
        const acme = await brands.create({name: "Acme"});
        const other = await brands.create({name: "Other"});

        const item = await items.create({title: "x", brand: acme._id, brands: [acme._id, other._id]});

        assert.equal(item.brand.name, "Acme");
        assert.deepEqual(item.brands.map((b: any) => b.name), ["Acme", "Other"]);
    });

    test("findById returns nothing for a missing record with references", async () => {
        assert.equal(await setup().items.findById("missing") ?? null, null);
    });

    test("delete tells whether the record existed", async () => {
        const {items} = setup();
        const item = await items.create({title: "one"});

        assert.equal(await items.delete(item._id), true);
        assert.equal(await items.delete(item._id), false);
    });
});
