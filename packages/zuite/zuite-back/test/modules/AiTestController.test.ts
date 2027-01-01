import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from "node:fs"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {AiProviderFactory} from "@drax/ai-back"
import {CommonConfig, DraxConfig} from "@drax/common-back"
import {afterEach, beforeEach, expect, test, vi} from "vitest"
import {AiTestController} from "../../src/modules/base/controllers/AiTestController.js"

let root: string
let storage: string
const prompt = vi.fn()

beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "drax-ai-test-"))
    storage = join(root, "files")
    mkdirSync(join(storage, "ai", "2026", "01"), {recursive: true})
    writeFileSync(join(storage, "ai", "2026", "01", "photo.png"), "image")
    writeFileSync(join(storage, "ai", "2026", "01", "notes.txt"), "text")
    writeFileSync(join(root, "secret.png"), "secret")
    DraxConfig.set(CommonConfig.FileDir, storage)
    prompt.mockReset().mockResolvedValue({output: "ok"})
    vi.spyOn(AiProviderFactory, "instance").mockReturnValue({prompt})
    vi.spyOn(console, "error").mockImplementation(() => {})
})

afterEach(() => {
    vi.restoreAllMocks()
    DraxConfig.set(CommonConfig.FileDir, undefined)
    rmSync(root, {recursive: true, force: true})
})

async function send(filepath: string) {
    const reply: any = {status: vi.fn(() => reply), send: vi.fn(() => reply)}
    await new AiTestController().prompt({headers: {}, body: {
        systemPrompt: "describe", visionImageMode: "base64", inputFiles: [{filepath, mimetype: "image/png"}],
    }} as any, reply)
    return reply.status.mock.calls[0]?.[0]
}

test("sends an uploaded image to the provider", async () => {
    expect(await send(join(storage, "ai", "2026", "01", "photo.png"))).toBeUndefined()
    expect(prompt.mock.calls[0][0].userImages).toEqual([{url: `data:image/png;base64,${Buffer.from("image").toString("base64")}`}])
})

test.each([
    ["outside the storage directory", () => join(root, "secret.png")],
    ["through a relative path", () => `${storage}/ai/2026/01/../../../../secret.png`],
    ["that is not an image", () => join(storage, "ai", "2026", "01", "notes.txt")],
    ["from the system", () => "/etc/passwd"],
])("rejects a file %s", async (_, path) => {
    expect(await send(path())).toBe(400)
    expect(prompt).not.toHaveBeenCalled()
})
