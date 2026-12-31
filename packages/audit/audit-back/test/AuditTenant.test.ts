import {afterAll, beforeAll, describe, expect, it} from "vitest";
import Fastify, {type FastifyInstance} from "fastify";
import {mkdtempSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {COMMON, CommonConfig, DraxConfig} from "@drax/common-back";
import {Rbac} from "@drax/identity-back";
import AuditRoutes from "../src/routes/AuditRoutes.js";
import AuditServiceFactory from "../src/factory/services/AuditServiceFactory.js";

describe("Audit tenant isolation", () => {
    const dir = mkdtempSync(join(tmpdir(), "drax-audit-"));
    const ids: Record<string, string> = {};
    let fastify: FastifyInstance;

    beforeAll(async () => {
        DraxConfig.set(CommonConfig.DbEngine, COMMON.DB_ENGINES.SQLITE);
        DraxConfig.set(CommonConfig.SqliteDbFile, join(dir, "test.db"));
        for (const [name, tenant] of [["one", {id: "t1"}], ["two", {id: "t2"}], ["none", null]] as const) {
            const audit = await AuditServiceFactory.instance.create({
                entity: name, action: "created", user: {id: "u1", username: "ana"}, tenant,
            } as any);
            ids[name] = audit._id;
        }

        fastify = Fastify();
        fastify.setValidatorCompiler(() => () => true);
        fastify.addHook("onRequest", async (request: any) => {
            const tenantId = request.headers["x-tenant"];
            request.rbac = new Rbac({id: "u1", username: "ana", tenantId} as any, {permissions: ["audit:view"]} as any);
        });
        await fastify.register(AuditRoutes);
    });

    afterAll(async () => {
        await fastify.close();
        rmSync(dir, {recursive: true, force: true});
    });

    const get = (url: string, tenant?: string) =>
        fastify.inject({method: "GET", url, headers: tenant ? {"x-tenant": tenant} : {}});

    it("reads by id only the audits of the session tenant", async () => {
        expect((await get(`/api/audits/${ids.one}`, "t1")).statusCode).toBe(200);
        expect((await get(`/api/audits/${ids.two}`, "t1")).statusCode).toBe(401);
        expect((await get(`/api/audits/${ids.none}`, "t1")).statusCode).toBe(401);
    });

    it("lets a session without tenant read every audit", async () => {
        for (const id of Object.values(ids)) {
            expect((await get(`/api/audits/${id}`)).statusCode).toBe(200);
        }
    });

    it("lists only the audits of the session tenant", async () => {
        const entities = (await get("/api/audits", "t1")).json().items.map((item: any) => item.entity);
        expect(entities).toEqual(["one"]);
    });

    it("rejects an orderBy that is not a field name", async () => {
        const inject = encodeURIComponent("(CASE WHEN (SELECT 1) THEN entity ELSE action END)");
        expect((await get(`/api/audits?orderBy=${inject}`)).statusCode).toBe(400);
        expect((await get("/api/audits?orderBy=user.username&order=asc")).statusCode).toBe(200);
        expect((await get("/api/audits?orderBy=entity&order=desc")).json().items.map((i: any) => i.entity))
            .toEqual(["two", "one", "none"]);
    });
});
