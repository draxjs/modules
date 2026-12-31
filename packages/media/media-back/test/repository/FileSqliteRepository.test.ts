import {afterEach, beforeEach, describe, expect, it} from "vitest";
import sqlite from "better-sqlite3";
import {mkdtempSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import FileSqliteRepository from "../../src/repository/sqlite/FileSqliteRepository.js";
import {FileService} from "../../src/services/FileService.js";
import {FileBaseSchema, FileSchema} from "../../src/schemas/FileSchema.js";

describe("FileSqliteRepository", () => {
    let dir: string;
    let dbFile: string;

    beforeEach(() => {
        dir = mkdtempSync(join(tmpdir(), "drax-file-"));
        dbFile = join(dir, "test.db");
        const db = new sqlite(dbFile);
        db.exec("CREATE TABLE tenants (_id TEXT PRIMARY KEY, name TEXT)");
        db.exec("INSERT INTO tenants VALUES ('t1', 'one'), ('t2', 'two')");
        db.close();
    });

    afterEach(() => rmSync(dir, {recursive: true, force: true}));

    function buildService() {
        const repository = new FileSqliteRepository(dbFile, false);
        repository.build();
        return new FileService(repository, FileBaseSchema as any, FileSchema as any);
    }

    const file = (id: string, tenant?: string): any => ({
        filename: `${id}.txt`, relativePath: `none/${id}.txt`, absolutePath: `/none/${id}.txt`, url: "u",
        mimetype: "text/plain", size: 1, createdBy: {id, username: `user-${id}`}, tenant,
    });

    it("stores the tenant and filters by tenant and owner", async () => {
        const service = buildService();
        const created = await service.create(file("u1", "t1"));
        await service.create(file("u2", "t2"));

        expect((created as any).tenant).toMatchObject({_id: "t1", name: "one"});
        const names = async (field: string, value: string) =>
            (await service.paginate({page: 1, limit: 5, filters: [{field, operator: "eq", value}]} as any))
                .items.map(item => item.filename);
        expect(await names("tenant", "t1")).toEqual(["u1.txt"]);
        expect(await names("createdBy.id", "u2")).toEqual(["u2.txt"]);
    });

    it("stores and filters isPublic", async () => {
        const service = buildService();
        await service.create({...file("u1"), isPublic: true});
        await service.create({...file("u2"), isPublic: false});

        const items = await service.find({filters: [{field: "isPublic", operator: "eq", value: true}]} as any);
        expect(items.map(item => [item.filename, item.isPublic])).toEqual([["u1.txt", true]]);
    });

    it("sorts by a nested field", async () => {
        const service = buildService();
        await service.create(file("b"));
        await service.create(file("a"));

        const items = await service.find({orderBy: "createdBy.username", order: "asc"} as any);
        expect(items.map(item => item.filename)).toEqual(["a.txt", "b.txt"]);
    });

    it("adds the tenant column to an existing table", async () => {
        buildService();
        const db = new sqlite(dbFile);
        const columns = () => db.pragma("table_info(File)").map((column: any) => column.name);
        if (columns().includes("tenant")) db.exec("ALTER TABLE File DROP COLUMN tenant");
        expect(columns()).not.toContain("tenant");

        await buildService().create(file("u1", "t1"));
        expect(columns()).toContain("tenant");
        db.close();
    });
});
