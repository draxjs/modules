import {randomUUID} from "node:crypto";
import {mkdtempSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {BadRequestError, ForbiddenError} from "@drax/common-back";
import {afterEach, describe, expect, test, vi} from "vitest";
import {z} from "zod";
import {
    AICrudController, AILogBaseSchema, AILogSchema, AILogService, AILogSqliteRepository,
    AgentSessionBaseSchema, AgentSessionSchema, AgentSessionService, AgentSessionSqliteRepository,
    BuildContextTool, BuilderTool, DeepSeekAiProvider, DraxAgent, ElevenLabsTTSProvider,
    GoogleAiProvider, KnowledgeService, OpenAiProvider, TTSProviderFactory,
} from "../src/index.js";
import type {IPromptTool} from "../src/index.js";

const usage = {tokens: 3, inputTokens: 2, outputTokens: 1, time: 1};
const directories: string[] = [];

function sqliteFile() {
    const directory = mkdtempSync(join(tmpdir(), "drax-ai-"));
    directories.push(directory);
    return join(directory, "test.sqlite");
}

/** Answers each call with the next message and records what was sent to the model. */
function openAi(messages: any[], log?: any) {
    const requests: any[] = [];
    const provider: any = new OpenAiProvider("key", "model", undefined, log);
    provider._client = {chat: {completions: {create: async (request: any) => {
        requests.push(structuredClone(request));
        return {usage: {total_tokens: 3, prompt_tokens: 2, completion_tokens: 1}, choices: [{message: messages.shift()}]};
    }}}};
    return {provider, requests};
}

const callTool = (args = "{}", name = "save") => ({role: "assistant", content: null,
    tool_calls: [{id: "call-1", type: "function", function: {name, arguments: args}}]});

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    directories.splice(0).forEach(directory => rmSync(directory, {recursive: true, force: true}));
});

describe("SQLite persistence", () => {
    test("an agent keeps a conversation and its usage", async () => {
        const repository = new AgentSessionSqliteRepository(sqliteFile(), false);
        repository.build();
        const sessionService = new AgentSessionService(repository, AgentSessionBaseSchema, AgentSessionSchema);
        const provider = {prompt: vi.fn(async () => ({output: "answer", ...usage}))};
        const agent = new DraxAgent(`sqlite-${randomUUID()}`).configure({provider, sessionService});
        const session = await agent.startSession();
        await agent.sendMessage({sessionId: session.id, message: "one"});
        // Forces the next message to read the stored conversation.
        agent.clearSessions();
        await agent.sendMessage({sessionId: session.id, message: "two"});
        const [record] = await sessionService.findBy("sessionId", session.id, 2);
        expect(record).toMatchObject({title: "one", tokens: 6, messageCount: 4});
        expect(record.messages!.map(message => message.content)).toEqual(["one", "answer", "two", "answer"]);
    });

    test("AI logs with unset fields can be created, listed and paginated", async () => {
        const repository = new AILogSqliteRepository(sqliteFile(), false);
        repository.build();
        const service = new AILogService(repository, AILogBaseSchema, AILogSchema);
        await service.create({provider: "openai", success: true});
        expect((await service.find({} as any))[0]).toMatchObject({provider: "openai", success: true});
        expect((await service.paginate({page: 1, limit: 10} as any)).items).toHaveLength(1);
    });
});

describe("agent turns", () => {
    test.each(["", "  ", null, undefined])("an empty answer (%j) does not block the conversation", async output => {
        const provider = {prompt: vi.fn(async () => ({output, ...usage}))};
        const agent = new DraxAgent(`empty-${randomUUID()}`).configure({provider, sessionService: false});
        const first = await agent.sendMessage({message: "hi"});
        expect(first.message).toContain("No pude generar una respuesta");
        agent.configure({emptyOutputMessage: "Nothing to say"});
        await expect(agent.sendMessage({message: "hi", sessionId: first.sessionId})).resolves.toMatchObject({message: "Nothing to say"});
    });

    test("an audio failure keeps the answer, its usage and the log", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        vi.spyOn(TTSProviderFactory, "instance").mockReturnValue({textToSpeech: async () => { throw new Error("PRIVATE"); }});
        const log = {create: vi.fn()};
        const {provider} = openAi([{content: "answer"}], log);
        const agent = new DraxAgent(`audio-${randomUUID()}`).configure({provider, sessionService: false});
        const result = await agent.sendMessage({message: "hi", audioResponse: true});
        expect(result).toMatchObject({message: "answer", tokens: 3, error: {code: "AGENT_AUDIO_FAILED", stage: "audio", audioFailed: true}});
        expect(result.audio).toBeUndefined();
        expect(JSON.stringify(result)).not.toContain("PRIVATE");
        expect(log.create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({success: true, tokens: 3, output: "answer"}));
    });
});

describe("tool failures", () => {
    const run = async (execute: IPromptTool["execute"], request = callTool()) => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        const {provider, requests} = openAi([request, {content: "explained"}]);
        const result = await provider.prompt({systemPrompt: "s", userInput: "u", tools: [{name: "save", description: "", execute}]});
        expect(result.output).toBe("explained");
        return JSON.parse(requests[1].messages.at(-1).content).error;
    };

    test("the model receives messages meant for clients", async () => {
        expect(await run(() => { throw new BadRequestError("Missing name"); })).toBe("Missing name");
        expect(await run(() => z.object({age: z.number()}).parse({age: "x"}))).toContain("age:");
    });

    test("internal errors are not disclosed", async () => {
        expect(await run(() => { throw new Error("connect 10.0.0.1"); })).toBe("Tool execution failed. The operation may not have been completed.");
    });

    test("unknown tools and invalid arguments are reported too", async () => {
        expect(await run(() => "ok", callTool("{}", "other"))).toBe("Tool not found: other");
        expect(await run(() => "ok", callTool("{bad"))).toContain("Invalid tool arguments");
    });

    test("a failed prompt is logged with the tokens already used", async () => {
        const log = {create: vi.fn()};
        const {provider} = openAi([callTool()], log);
        await expect(provider.prompt({systemPrompt: "s", toolMaxIterations: 1,
            tools: [{name: "save", description: "", execute: () => "ok"}]})).rejects.toThrow("max iterations");
        expect(log.create).toHaveBeenCalledWith(expect.objectContaining({success: false, tokens: 3, inputTokens: 2, outputTokens: 1}));
    });
});

describe("providers", () => {
    const google = (response: any) => {
        const provider: any = new GoogleAiProvider("key", "model");
        provider._client = {models: {generateContent: async () => response}};
        return provider.prompt({systemPrompt: "s", userInput: "u"});
    };

    test("Google returns an empty answer as empty text and explains a blocked prompt", async () => {
        await expect(google({text: undefined})).resolves.toMatchObject({output: ""});
        await expect(google({promptFeedback: {blockReason: "SAFETY"}})).rejects.toThrow("blocked the prompt: SAFETY");
    });

    test("DeepSeek asks for an embedding model", async () => {
        await expect(new DeepSeekAiProvider("key", "model").generateEmbedding({text: "x"} as any)).rejects.toThrow("specify one");
    });

    test("the SDK clients are loaded on demand", async () => {
        for (const provider of [new OpenAiProvider("key", "model"), new DeepSeekAiProvider("key", "model"), new GoogleAiProvider("key", "model")]) {
            expect(() => provider.client).toThrow("loadClient()");
            expect(await provider.loadClient()).toBe(provider.client);
        }
    });

    test("ElevenLabs falls back to its configuration for empty values and logs each request", async () => {
        const fetchMock = vi.fn(async () => new Response("audio", {headers: {"content-type": "audio/mpeg"}}));
        vi.stubGlobal("fetch", fetchMock);
        const log = {create: vi.fn()};
        const tts = new ElevenLabsTTSProvider("key", "default-model", "default-voice", undefined, "mp3_44100_128", log as any);
        await tts.textToSpeech({text: "hola", model: "", voiceId: "", user: "u1", tenant: "t1"});
        const [url, request] = fetchMock.mock.calls[0] as any;
        expect(String(url)).toContain("/default-voice?");
        expect(JSON.parse(request.body).model_id).toBe("default-model");
        expect(log.create).toHaveBeenLastCalledWith(expect.objectContaining({provider: "elevenlabs", model: "default-model", success: true, user: "u1", tenant: "t1"}));

        fetchMock.mockResolvedValueOnce(new Response("quota", {status: 429}));
        await expect(tts.textToSpeech({text: "hola"})).rejects.toThrow("429");
        expect(log.create).toHaveBeenLastCalledWith(expect.objectContaining({success: false}));
    });
});

describe("AICrudController", () => {
    const call = async (rbac: any, body: any) => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        const reply: any = {status: vi.fn(() => reply), send: vi.fn(() => reply)};
        await new AICrudController().prompt({rbac, body, headers: {}}, reply);
        return reply.status.mock.calls[0][0];
    };

    test("answers 403 without permission and 400 for an invalid body", async () => {
        expect(await call({assertPermission: () => { throw new ForbiddenError(); }}, {})).toBe(403);
        expect(await call({assertPermission: () => {}}, {})).toBe(400);
    });
});

describe("KnowledgeService", () => {
    const service = new KnowledgeService();

    test("chunks keep the whole text", () => {
        expect(service.chunkTextBySentence("Uno. Dos sin punto final", 10)).toEqual(["Uno.", "Dos sin punto final"]);
        expect(service.chunkTextBySentence("Sin puntos")).toEqual(["Sin puntos"]);
        expect(service.chunkTextBySentence("Uno. ")).toEqual(["Uno."]);
        expect(service.chunkTextBySentence("")).toEqual([]);
    });

    test("pages are read without code and keep their case", async () => {
        vi.stubGlobal("fetch", async () => new Response(
            "<body><style>.a{color:red}</style><h1>Hola Ana</h1><script>var secret = 1</script></body>"));
        expect(await service.getFromUrl("http://example.test")).toBe("Hola Ana");
    });
});

describe("entity tools", () => {
    const schemaOf = (tool: BuilderTool, name: string): any => tool.getTools().find(item => item.name === name)!.parameters;

    test("keeps descriptions and supports dates inside unions and records", () => {
        const tool = new BuilderTool({
            entityName: "Task", methods: ["create"], service: {create: async (data: any) => data} as any,
            schema: z.object({
                title: z.string().optional().describe("Short title"),
                owner: z.object({name: z.string().describe("Full name")}).describe("Responsible"),
                due: z.date().describe("Due date"),
                when: z.union([z.date(), z.string()]),
                marks: z.record(z.string(), z.date()),
            }),
        });
        const {properties} = schemaOf(tool, "Task_create").properties.data;
        expect(properties.title.description).toBe("Short title");
        expect(properties.owner).toMatchObject({description: "Responsible", properties: {name: {description: "Full name"}}});
        expect(properties.due).toMatchObject({type: "string", format: "date-time", description: "Due date"});
        expect(JSON.stringify(properties.when)).toContain("date-time");
        expect(JSON.stringify(properties.marks)).toContain("date-time");
    });

    test("fromPromptContext applies the permissions of the trusted access context", async () => {
        const service: any = {findById: async () => ({_id: "1", user: "other"})};
        const find = (permissions: string[]) => {
            const input = {message: "", userId: "me", accessContext: {userId: "me", tenantId: null, permissions}};
            const tool = BuildContextTool.fromPromptContext({
                entityName: "Task", methods: ["findById"], schema: z.object({title: z.string()}), service,
                userAssert: true, permission: {ViewAll: "task:viewAll"} as any,
            }, {input, session: {id: "s", messages: [], createdAt: new Date(), updatedAt: new Date()}});
            return tool.getTools()[0].execute({id: "1"});
        };
        await expect(find([])).rejects.toThrow();
        await expect(find(["task:viewAll"])).resolves.toMatchObject({_id: "1"});
    });
});
