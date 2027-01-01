import {describe, test} from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {AbstractSqliteRepository} from "../../src/index.js";
import type {SqliteTableField} from "@drax/common-back";

const column = (name: string): SqliteTableField => ({name, type: "TEXT", unique: false, primary: false});

class BrandRepository extends AbstractSqliteRepository<any, any, any> {
    protected tableName: string = "Brand";
    protected populateFields = [];
    protected tableFields: SqliteTableField[] = ["name", "code", "password", "recoveryCode", "emailCode", "phoneCode", "authSubject"].map(column);
}

class BoardRepository extends AbstractSqliteRepository<any, any, any> {
    protected tableName: string = "Board";
    protected populateFields = [];
    protected tableFields: SqliteTableField[] = [column("identifier"), column("title")];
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

    test("update keeps a column named identifier", async () => {
        const file = `/tmp/${randomUUID()}.db`;
        const boards = new BoardRepository(file);
        boards.build();
        const board = await boards.create({identifier: "sales", title: "Sales"});
        const other = await boards.create({identifier: "users", title: "Users"});

        const updated = await boards.update(board._id, {identifier: "sales-2", title: "New"});
        assert.equal(updated.identifier, "sales-2");
        assert.equal(updated.title, "New");

        const partial = await boards.updatePartial(board._id, {title: "Partial"});
        assert.equal(partial.identifier, "sales-2");
        assert.equal(partial.title, "Partial");
        assert.equal((await boards.findById(other._id)).title, "Users");
    });

    test("groupBy populates references without exposing credentials", async () => {
        const {brands, items} = setup();
        const acme = await brands.create({
            name: "Acme", code: "AC", password: "x", recoveryCode: "x", emailCode: "x", phoneCode: "x", authSubject: "x"
        });
        await items.create({title: "x", brand: acme._id});
        await items.create({title: "y", brand: acme._id});
        await items.create({title: "z"});

        const result = await items.groupBy({fields: ["brand"]});

        assert.equal(result.length, 2);
        assert.equal(result[0].count, 2);
        assert.equal(result[0].brand._id, acme._id);
        assert.equal(result[0].brand.name, "Acme");
        assert.equal(result[0].brand.code, "AC");
        for (const secret of ["password", "recoveryCode", "emailCode", "phoneCode", "authSubject"]) {
            assert.equal(secret in result[0].brand, false, secret);
        }
        assert.equal(result[1].brand, null);
    });
});
