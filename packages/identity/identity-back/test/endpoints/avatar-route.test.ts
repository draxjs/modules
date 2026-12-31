import {afterAll, beforeAll, describe, expect, it, vi} from "vitest"
import fastifyMultipart from "@fastify/multipart"
import fastifyStatic from "@fastify/static"
import {existsSync, mkdirSync, rmSync} from "node:fs"
import {join} from "node:path"
import {Readable} from "node:stream"
import {identityResolvers, UserServiceFactory} from "@drax/identity-back"
import {TestSetup} from "../setup/TestSetup"

const root = vi.hoisted(() => {
    process.env.DRAX_AVATAR_DIR = "custom-avatars"
    process.env.DRAX_MAX_UPLOAD_SIZE = "1000"
    return process.env.DRAX_FILE_DIR = `/tmp/drax-avatar-${crypto.randomUUID()}`
})

class AvatarTestSetup extends TestSetup {
    protected registerPlugins(fastify: any) {
        fastify.register(fastifyMultipart)
        fastify.register(fastifyStatic, {root, serve: false})
    }
}

describe("Avatar directory", () => {
    const testSetup = new AvatarTestSetup("sqlite")
    const resolvers = identityResolvers as any
    let token: string

    beforeAll(async () => {
        mkdirSync(root)
        await testSetup.setup()
        token = (await testSetup.rootUserLogin()).accessToken
    })

    afterAll(async () => {
        await testSetup.dropAndClose()
        rmSync(root, {recursive: true, force: true})
    })

    const expectServed = async (url: string, content: string) => {
        expect(url).toMatch(/\/api\/users\/avatar\/[^/]+$/)
        const filename = url.split("/").pop()!
        expect(existsSync(join(root, "custom-avatars", filename))).toBe(true)
        const response = await testSetup.fastifyInstance.inject({method: "GET", url: `/api/users/avatar/${filename}`})
        expect([response.statusCode, response.body]).toEqual([200, content])
    }

    it("serves from DRAX_AVATAR_DIR the avatar uploaded by REST", async () => {
        const payload = ["--x", 'Content-Disposition: form-data; name="file"; filename="me.png"', "Content-Type: image/png",
            "", "rest", "--x--", ""].join("\r\n")
        const response = await testSetup.fastifyInstance.inject({
            method: "POST", url: "/api/users/avatar", payload,
            headers: {Authorization: `Bearer ${token}`, "content-type": "multipart/form-data; boundary=x"},
        })
        expect(response.statusCode).toBe(200)
        await expectServed(response.json().url, "rest")
    })

    it("serves from DRAX_AVATAR_DIR the avatar uploaded by GraphQL", async () => {
        const id = String(testSetup.rootUser._id)
        await resolvers.Mutation.changeAvatar(null,
            {file: {name: "me.png", type: "image/png", blobParts: Readable.from([Buffer.from("graphql")])}},
            {authUser: {id}, rbac: {assertAuthenticated: () => {}}})
        await expectServed((await UserServiceFactory().findById(id)).avatar!, "graphql")
    })
})
