import Fastify from "fastify";
import {DraxConfig, ForbiddenError} from "@drax/common-back";
import type {GoogleGenAI} from "@google/genai";
import {afterAll, afterEach, beforeAll, expect, test, vi} from "vitest";
import AIPermissions from "../src/permissions/AIPermissions.js";
import GoogleAiProvider from "../src/providers/ai/GoogleAiProvider.js";
import OpenAiProvider from "../src/providers/ai/OpenAiProvider.js";
import AIRoutes from "../src/routes/AIRoutes.js";

const log = vi.hoisted(() => ({create: vi.fn()}))
vi.mock("../src/factory/services/AILogServiceFactory.js", () => ({default: {instance: log}}))

const app = Fastify()
const assertPermission = vi.fn()

beforeAll(async () => {
    app.addHook("onRequest", async request => {
        Object.assign(request, {rbac: {assertPermission}})
    })
    await app.register(AIRoutes)
})

afterEach(() => {
    assertPermission.mockReset()
    log.create.mockReset()
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    for (const key of ["AI_PROVIDER", "DRAX_DB_ENGINE", "OPENAI_API_KEY", "OPENAI_MODEL", "OPENAI_IMAGE_MODEL",
        "GOOGLE_AI_API_KEY", "GOOGLE_AI_MODEL", "GOOGLE_AI_IMAGE_MODEL", "DEEPSEEK_API_KEY", "DEEPSEEK_MODEL"]) {
        DraxConfig.set(key, undefined)
    }
})

afterAll(async () => {
    await app.close()
})

function generateImage(payload: {prompt: string, model?: string}) {
    return app.inject({method: "POST", url: "/api/ai/images/generate", payload})
}

test("OpenAI uses the configured image model unless the request supplies one", async () => {
    vi.stubEnv("AI_PROVIDER", "OpenAi")
    vi.stubEnv("DRAX_DB_ENGINE", "mongo")
    vi.stubEnv("OPENAI_API_KEY", "test-key")
    vi.stubEnv("OPENAI_MODEL", "text-model")
    vi.stubEnv("OPENAI_IMAGE_MODEL", "default-image-model")
    const generate = vi.fn().mockResolvedValue({data: [{b64_json: "aW1hZ2U="}]})
    vi.spyOn(OpenAiProvider.prototype, "client", "get").mockReturnValue({images: {generate}})

    const defaultResponse = await generateImage({prompt: "A lighthouse"})
    expect(defaultResponse.statusCode).toBe(200)
    expect(generate).toHaveBeenNthCalledWith(1, {
        model: "default-image-model", prompt: "A lighthouse", output_format: "png",
    })
    expect(defaultResponse.json()).toEqual({
        model: "default-image-model", encoding: "base64",
        images: [{data: "aW1hZ2U=", contentType: "image/png"}],
    })

    const selectedResponse = await generateImage({prompt: "A lighthouse", model: "selected-image-model"})
    expect(selectedResponse.statusCode).toBe(200)
    expect(generate).toHaveBeenNthCalledWith(2, {
        model: "selected-image-model", prompt: "A lighthouse", output_format: "png",
    })
    expect(selectedResponse.json().model).toBe("selected-image-model")
    expect(log.create).toHaveBeenCalledTimes(2)
    expect(log.create).toHaveBeenLastCalledWith(expect.objectContaining({
        provider: "openai", model: "selected-image-model", operationTitle: "generic-ai-image",
        input: JSON.stringify({prompt: "A lighthouse"}), success: true,
    }))
    expect(JSON.stringify(log.create.mock.calls)).not.toContain("aW1hZ2U=")
    expect(assertPermission).toHaveBeenCalledWith(AIPermissions.Prompt)
})

test("Google uses its image model and returns only final image parts", async () => {
    vi.stubEnv("AI_PROVIDER", "GoogleAi")
    vi.stubEnv("DRAX_DB_ENGINE", "mongo")
    vi.stubEnv("GOOGLE_AI_API_KEY", "test-key")
    vi.stubEnv("GOOGLE_AI_MODEL", "text-model")
    vi.stubEnv("GOOGLE_AI_IMAGE_MODEL", "models/default-image-model")
    const generateContent = vi.fn().mockResolvedValue({candidates: [{content: {parts: [
        {text: "Here's the image."},
        {thought: true, inlineData: {data: "dGhvdWdodA==", mimeType: "image/png"}},
        {inlineData: {data: "aW1hZ2U=", mimeType: "image/jpeg"}},
    ]}}]})
    vi.spyOn(GoogleAiProvider.prototype, "client", "get").mockReturnValue({
        models: {generateContent},
    } as unknown as GoogleGenAI)

    const response = await generateImage({prompt: "A lighthouse"})
    expect(response.statusCode).toBe(200)
    expect(generateContent).toHaveBeenCalledWith({
        model: "models/default-image-model", contents: "A lighthouse",
        config: {responseModalities: ["TEXT", "IMAGE"]},
    })
    expect(response.json()).toEqual({
        model: "models/default-image-model", encoding: "base64",
        images: [{data: "aW1hZ2U=", contentType: "image/jpeg"}],
    })
})

test("the endpoint rejects blank prompts and models", async () => {
    expect((await generateImage({prompt: " "})).statusCode).toBe(400)
    expect((await generateImage({prompt: "A lighthouse", model: " "})).statusCode).toBe(400)
})

test("an image request requires a model when no image default is configured", async () => {
    const openAi = new OpenAiProvider("test-key", "text-model", "vision-model")
    const googleAi = new GoogleAiProvider("test-key", "text-model", "vision-model")

    await expect(openAi.generateImage({prompt: "A lighthouse"})).rejects.toThrow("OPENAI_IMAGE_MODEL")
    await expect(googleAi.generateImage({prompt: "A lighthouse"})).rejects.toThrow("GOOGLE_AI_IMAGE_MODEL")
})

test("DeepSeek returns a client error for unsupported image generation", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    vi.stubEnv("AI_PROVIDER", "DeepSeek")
    vi.stubEnv("DRAX_DB_ENGINE", "mongo")
    vi.stubEnv("DEEPSEEK_API_KEY", "test-key")
    vi.stubEnv("DEEPSEEK_MODEL", "deepseek-chat")

    const response = await generateImage({prompt: "A lighthouse"})
    expect(response.statusCode).toBe(400)
    expect(response.json().message).toBe("The configured AI provider does not support image generation")
})

test("the endpoint requires the AI prompt permission", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    assertPermission.mockImplementation(() => { throw new ForbiddenError() })
    expect((await generateImage({prompt: "A lighthouse"})).statusCode).toBe(403)
})
