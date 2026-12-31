import {describe, it, beforeAll, beforeEach, afterAll, expect} from "vitest";
// @ts-ignore
import FormData from "form-data";
import {existsSync, mkdirSync, readdirSync, writeFileSync} from "node:fs";
import {rm} from "node:fs/promises";
import {join} from "node:path";
import {CommonConfig, DraxConfig} from "@drax/common-back";
import {CreateOrUpdateRole, CreateUserIfNotExist} from "@drax/identity-back";
import MediaRoutes from "../../src/routes/MediaRoutes.js";
import FileRoutes from "../../src/routes/FileRoutes.js";
import MediaPermissions from "../../src/permissions/MediaPermissions.js";
import FilePermissions from "../../src/permissions/FilePermissions.js";
import {FileServiceFactory} from "../../src/factory/services/FileServiceFactory.js";
import TestSetup from "../setup/TestSetup.js";

//Own directory: the other suites run in parallel and share test/store
const storeDir = "packages/media/media-back/test/store-ownership";
const storePath = join(process.cwd(), storeDir);

describe("File ownership and storage limits", () => {
    const testSetup = new TestSetup({
        routes: [MediaRoutes, FileRoutes],
        permissions: [MediaPermissions, FilePermissions],
    });
    const tokens: Record<string, string> = {};

    beforeAll(async () => {
        await testSetup.setup();
        DraxConfig.set(CommonConfig.FileDir, storeDir);
        const own = [
            MediaPermissions.UploadFile, FilePermissions.View, FilePermissions.Create,
            FilePermissions.Update, FilePermissions.Delete,
        ];
        await CreateOrUpdateRole({name: "Uploader", permissions: own, childRoles: [], readonly: true} as any);
        await CreateOrUpdateRole({
            name: "Supervisor", childRoles: [], readonly: true,
            permissions: [...own, FilePermissions.ViewAll, FilePermissions.UpdateAll, FilePermissions.DeleteAll],
        } as any);
        const users = [
            ["ana", "Uploader", "one"], ["beto", "Uploader", "one"],
            ["carla", "Supervisor", "one"], ["dario", "Supervisor", "two"],
        ];
        for (const [username, role, tenant] of users) {
            await CreateUserIfNotExist({
                active: true, name: username, username, password: "123456789",
                email: `${username}@example.com`, phone: "123456789", role, tenant,
            } as any);
            tokens[username] = (await testSetup.login(username, "123456789")).accessToken;
        }
    });

    beforeEach(async () => {
        await testSetup.dropCollection("File");
        await rm(storePath, {recursive: true, force: true});
        mkdirSync(storePath, {recursive: true});
    });

    afterAll(async () => {
        await rm(storePath, {recursive: true, force: true});
        await testSetup.dropAndClose();
    });

    async function call(method: any, url: string, user: string, payload?: any, headers: any = {}) {
        const resp = await testSetup.fastifyInstance.inject({
            method, url, payload, headers: {...headers, Authorization: `Bearer ${tokens[user]}`},
        });
        return {status: resp.statusCode, body: resp.json()};
    }

    async function upload(user: string, content: Buffer = Buffer.from("hola")) {
        const form = new FormData();
        form.append("file", content, {filename: "nota.txt", contentType: "text/plain"});
        const {status, body} = await call("POST", "/api/file/docs", user, form.getBuffer(), form.getHeaders());
        const record = status === 200
            ? await FileServiceFactory.instance.findOneBy("relativePath", body.filepath)
            : null;
        return {status, body, id: record?._id, path: status === 200 ? new URL(body.url).pathname : ""};
    }

    const metadata = (relativePath: string) => ({
        filename: "x.txt", relativePath, absolutePath: "/x.txt", url: "/x.txt", mimetype: "text/plain", size: 1,
    });

    it("lists an upload to its owner and keeps it inside the tenant", async () => {
        const {id} = await upload("ana");

        expect((await call("GET", "/api/file", "ana")).body.total).toBe(1);
        expect((await call("GET", "/api/file", "beto")).body.total).toBe(0);
        expect((await call("GET", "/api/file", "carla")).body.total).toBe(1);
        expect((await call("GET", "/api/file", "dario")).body.total).toBe(0);
        expect((await call("GET", `/api/file/${id}`, "dario")).status).toBe(401);
    });

    it("rejects reading, editing and deleting another user's record by id", async () => {
        const {id, body} = await upload("ana");

        expect((await call("GET", `/api/file/${id}`, "beto")).status).toBe(401);
        expect((await call("PUT", `/api/file/${id}`, "beto", {description: "x"})).status).toBe(401);
        expect((await call("PATCH", `/api/file/${id}`, "beto", {description: "x"})).status).toBe(401);
        expect((await call("DELETE", `/api/file/${id}`, "beto")).status).toBe(401);
        expect(existsSync(body.filepath)).toBe(true);
    });

    it("lists and shows public files to the users of the same tenant, without letting them change it", async () => {
        const {id, body, path} = await upload("ana");
        expect((await call("PATCH", `/api/file/${id}`, "ana", {isPublic: true})).status).toBe(200);
        await upload("ana");

        for (const url of ["/api/file", "/api/file?search=nota"]) {
            const list = (await call("GET", url, "beto")).body;
            expect(list.items.map((item: any) => item._id)).toEqual([id]);
        }
        expect((await call("GET", "/api/file/find", "beto")).body).toHaveLength(1);
        expect((await call("GET", "/api/file/search?search=nota", "beto")).body).toHaveLength(1);
        expect((await call("GET", `/api/file/${id}`, "beto")).status).toBe(200);

        expect((await call("PATCH", `/api/file/${id}`, "beto", {isPublic: false})).status).toBe(401);
        expect((await call("DELETE", `/api/file/${id}`, "beto")).status).toBe(401);
        expect((await call("DELETE", path, "beto")).status).toBe(401);
        expect(existsSync(body.filepath)).toBe(true);

        expect((await call("GET", "/api/file", "dario")).body.total).toBe(0);
        expect((await call("GET", `/api/file/${id}`, "dario")).status).toBe(401);
    });

    it("does not let a request filter widen the visible files", async () => {
        await upload("ana");
        for (const group of ["owner", "visible", "g"]) {
            const {body} = await call("GET", `/api/file?filters=size;gte;0;${group}`, "beto");
            expect(body.total).toBe(0);
        }
        expect((await call("GET", "/api/file?filters=size;gte;0;$visible", "beto")).status).toBe(400);
    });

    it("lets the owner and users with the All permissions operate the record", async () => {
        const first = await upload("ana");
        expect((await call("GET", `/api/file/${first.id}`, "ana")).status).toBe(200);
        expect((await call("PATCH", `/api/file/${first.id}`, "carla", {description: "x"})).status).toBe(200);
        expect((await call("DELETE", `/api/file/${first.id}`, "carla")).status).toBe(200);
        expect(existsSync(first.body.filepath)).toBe(false);

        const second = await upload("ana");
        expect((await call("DELETE", `/api/file/${second.id}`, "ana")).status).toBe(200);
        expect(existsSync(second.body.filepath)).toBe(false);
    });

    it("checks owner and tenant when deleting by path", async () => {
        const {path, body} = await upload("ana");

        for (const query of ["", "?deleteMetadata=false"]) {
            expect((await call("DELETE", path + query, "beto")).status).toBe(401);
            expect((await call("DELETE", path + query, "dario")).status).toBe(401);
        }
        expect(existsSync(body.filepath)).toBe(true);

        expect((await call("DELETE", path, "ana")).body).toMatchObject({deleted: true, metadataDeleted: true});
        expect(existsSync(body.filepath)).toBe(false);

        const other = await upload("ana");
        expect((await call("DELETE", other.path, "carla")).status).toBe(200);
    });

    it.each(["PUT", "PATCH"])("%s keeps the storage fields and the owner", async (method) => {
        const {id, body} = await upload("ana");
        const victim = join(storePath, "victim.txt");
        writeFileSync(victim, "v");

        const resp = await call(method, `/api/file/${id}`, "ana", {
            filename: "otro.txt", relativePath: `${storeDir}/victim.txt`, absolutePath: victim,
            createdBy: {username: "beto"}, description: "nueva",
        });

        expect(resp.status).toBe(200);
        expect(resp.body).toMatchObject({
            filename: body.filename, relativePath: body.filepath, description: "nueva",
            createdBy: {username: "ana"}, updatedBy: {username: "ana"},
        });
        expect(resp.body.createdBy.id).toBeTruthy();

        await call("DELETE", `/api/file/${id}`, "ana");
        expect(existsSync(victim)).toBe(true);
    });

    it("rejects registering a path that already has a record", async () => {
        const {body} = await upload("ana");
        const paths = [body.filepath, body.filepath.replace("/docs/", "/docs/../docs/"), join(process.cwd(), body.filepath)];

        for (const path of paths) {
            expect((await call("POST", "/api/file", "beto", metadata(path))).status).toBe(400);
        }
    });

    it("never deletes a file outside the storage directory", async () => {
        const outside = join(storePath, "..", "outside.txt");
        writeFileSync(outside, "v");
        try {
            const created = await call("POST", "/api/file", "ana", metadata(`${storeDir}/../outside.txt`));
            expect(created.status).toBe(200);
            expect((await call("DELETE", `/api/file/${created.body._id}`, "ana")).status).toBe(200);
            expect(existsSync(outside)).toBe(true);
        } finally {
            await rm(outside, {force: true});
        }
    });

    it.each(["..%2F..%2F..%2Fvictim.txt", "..%5Cvictim.txt", ".."])("rejects the filename %s", async (filename) => {
        const victim = join(storePath, "victim.txt");
        writeFileSync(victim, "v");

        for (const method of ["GET", "DELETE"]) {
            const {status} = await call(method, `/api/file/docs/2024/03/${filename}`, "carla");
            expect(status).toBeGreaterThanOrEqual(400);
            expect(status).toBeLessThan(500);
        }
        expect(existsSync(victim)).toBe(true);
    });

    it("answers 400 when the request has no file", async () => {
        const form = new FormData();
        form.append("name", "x");
        const multipart = await call("POST", "/api/file/docs", "ana", form.getBuffer(), form.getHeaders());
        expect(multipart.status).toBe(400);
        expect((await call("POST", "/api/file/docs", "ana", {name: "x"})).status).toBe(400);
    });

    it("leaves nothing on disk when the upload exceeds the maximum size", async () => {
        expect((await upload("ana", Buffer.alloc(1000001, 1))).status).toBe(400);

        const files = readdirSync(storePath, {recursive: true, withFileTypes: true}).filter(e => e.isFile());
        expect(files).toEqual([]);
        expect((await call("GET", "/api/file", "ana")).body.total).toBe(0);
    });
});
