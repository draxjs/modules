import {afterAll, beforeAll, beforeEach, describe, expect, it, vi} from "vitest"
import fastifyMultipart from "@fastify/multipart"
import {CommonConfig, DraxConfig} from "@drax/common-back"
import {mkdirSync, rmSync, statSync} from "node:fs"
import {join} from "node:path"
import {TestSetup} from "../setup/TestSetup"

const root = vi.hoisted(() => process.env.DRAX_FILE_DIR = `/tmp/drax-upload-${crypto.randomUUID()}`)
const MB = 1024 * 1024

class UploadTestSetup extends TestSetup {
    protected registerPlugins(fastify: any) {
        fastify.register(fastifyMultipart)
    }
}

describe("Upload size limit", () => {
    const testSetup = new UploadTestSetup("sqlite")
    let token: string

    beforeAll(async () => {
        mkdirSync(root)
        await testSetup.setup()
        token = (await testSetup.rootUserLogin()).accessToken
    })

    beforeEach(() => {
        delete process.env.DRAX_MAX_UPLOAD_SIZE
        DraxConfig.set(CommonConfig.MaxUploadSize, undefined)
    })

    afterAll(async () => {
        await testSetup.dropAndClose()
        rmSync(root, {recursive: true, force: true})
    })

    const upload = async (size: number) => {
        const response = await testSetup.fastifyInstance.inject({
            method: "POST", url: "/api/users/avatar",
            headers: {Authorization: `Bearer ${token}`, "content-type": "multipart/form-data; boundary=x"},
            payload: Buffer.concat([
                Buffer.from('--x\r\nContent-Disposition: form-data; name="file"; filename="me.png"\r\nContent-Type: image/png\r\n\r\n'),
                Buffer.alloc(size, 1), Buffer.from("\r\n--x--\r\n"),
            ]),
        })
        return {status: response.statusCode, stored: response.statusCode === 200
            ? statSync(join(root, "avatar", response.json().filename)).size : null}
    }

    it("accepts up to 5 MB by default and stores the whole file", async () => {
        expect(await upload(3 * MB)).toEqual({status: 200, stored: 3 * MB})
        expect(await upload(5 * MB)).toEqual({status: 200, stored: 5 * MB})
        expect(await upload(5 * MB + 1)).toEqual({status: 400, stored: null})
    })

    it.each(["", "invalid"])("uses the default when DRAX_MAX_UPLOAD_SIZE is %j", async (value) => {
        process.env.DRAX_MAX_UPLOAD_SIZE = value
        expect(await upload(2 * MB)).toEqual({status: 200, stored: 2 * MB})
        expect(await upload(6 * MB)).toEqual({status: 400, stored: null})
    })

    it("respects DRAX_MAX_UPLOAD_SIZE", async () => {
        process.env.DRAX_MAX_UPLOAD_SIZE = "2000"
        expect(await upload(2000)).toEqual({status: 200, stored: 2000})
        expect(await upload(2001)).toEqual({status: 400, stored: null})
    })
})
