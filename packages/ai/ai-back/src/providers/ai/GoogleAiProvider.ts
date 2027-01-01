import type {
    GoogleGenAI,
    Modality,
    Content,
    FunctionCall,
    FunctionDeclaration,
    GenerateContentConfig,
    Part
} from "@google/genai";
import {toJSONSchema} from "zod";
import {BadRequestError} from "@drax/common-back";
import type {
    IGenerateImageParams,
    IGenerateImageResponse,
    IPromptContentPart,
    IPromptMessage,
    IPromptParams,
    IPromptResponse,
    IPromptTool
} from "../../interfaces/IAIProvider.js";
import type {AILogService} from "../../services/AILogService.js";
import AbstractAiProvider from "./AbstractAiProvider.js";

class GoogleAiProvider extends AbstractAiProvider{
    protected _apiKey: string
    protected _model: any
    protected _visionModel?: string
    protected _client: GoogleGenAI | undefined

    constructor(apiKey: string, model: string, visionModel?: string, aiLogService?: AILogService,
                private readonly imageModel?: string) {

        if (!apiKey) {
            throw new Error("Google AI apiKey required")
        }
        if (!model) {
            throw new Error("Google AI model required")
        }

        super("googleai", aiLogService)

        this._apiKey = apiKey
        this._model = model
        this._visionModel = visionModel
    }

    get model(){
        if(!this._model){
            throw new Error("Google AI model not found")
        }
        return this._model;
    }

    get client(){
        if(!this._client){
            throw new Error("Google AI client not loaded, call loadClient() first")
        }

        return this._client
    }

    /** The SDK is an optional peer dependency: it is imported only when this provider is used. */
    async loadClient(){
        if(!this._client){
            const {GoogleGenAI} = await import("@google/genai")
            this._client = new GoogleGenAI({
                apiKey: this._apiKey,
            });
        }

        return this.client
    }

    protected get visionModel(){
        return this._visionModel
    }

    async generateImage(input: IGenerateImageParams): Promise<IGenerateImageResponse> {
        const model = input.model ?? this.imageModel
        if (!model) {
            throw new BadRequestError("Specify an image model or configure GOOGLE_AI_IMAGE_MODEL")
        }
        if (!/^(?:models\/)?[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(model)) {
            throw new BadRequestError("Invalid Google AI image model name")
        }

        return this.withImageLog(input, model, async usage => {
            const client = await this.loadClient()
            const response = await client.models.generateContent({
                model,
                contents: input.prompt,
                config: {responseModalities: ["TEXT", "IMAGE"] as Modality[]},
            })
            usage.tokens = response.usageMetadata?.totalTokenCount
            usage.inputTokens = response.usageMetadata?.promptTokenCount
            usage.outputTokens = response.usageMetadata?.candidatesTokenCount
            const parts = (response.candidates ?? []).flatMap(candidate => candidate.content?.parts ?? [])
            const images: IGenerateImageResponse["images"] = []
            for (const part of parts) {
                const image = part.inlineData
                if (!part.thought && image?.data && image.mimeType?.startsWith("image/")) {
                    images.push({data: image.data, contentType: image.mimeType})
                }
            }

            if (!images.length) {
                throw new Error("Google AI returned no generated images")
            }

            return {model, encoding: "base64", images}
        })
    }

    protected buildUserContent(input: IPromptParams): Part[] {
        if(input.userContent && input.userContent.length > 0){
            return this.mapContentParts(input.userContent)
        }

        if(input.userImages && input.userImages.length > 0){
            const content: Part[] = []

            if(input.userInput){
                content.push({text: input.userInput})
            }

            content.push(...input.userImages.map(image => this.mapImageUrl(image.url)))

            return content
        }

        return input.userInput ? [{text: input.userInput}] : [{text: ""}]
    }

    protected mapContentParts(content: IPromptContentPart[]): Part[]{
        return content.map(part => {
            if(part.type === 'text'){
                return {
                    text: part.text
                }
            }

            return this.mapImageUrl(part.imageUrl)
        })
    }

    protected mapImageUrl(url: string): Part {
        const dataUrlMatch = url.match(/^data:([^;,]+);base64,(.+)$/)

        if(dataUrlMatch){
            return {
                inlineData: {
                    mimeType: dataUrlMatch[1],
                    data: dataUrlMatch[2],
                }
            }
        }

        return {
            fileData: {
                fileUri: url,
                mimeType: this.inferImageMimeType(url),
            }
        }
    }

    protected inferImageMimeType(url: string){
        const normalizedUrl = url.split("?")[0].toLowerCase()

        if(normalizedUrl.endsWith(".png")){
            return "image/png"
        }
        if(normalizedUrl.endsWith(".webp")){
            return "image/webp"
        }
        if(normalizedUrl.endsWith(".gif")){
            return "image/gif"
        }
        if(normalizedUrl.endsWith(".bmp")){
            return "image/bmp"
        }
        if(normalizedUrl.endsWith(".heic")){
            return "image/heic"
        }
        if(normalizedUrl.endsWith(".heif")){
            return "image/heif"
        }

        return "image/jpeg"
    }

    protected mapHistory(history: IPromptMessage[] = []): Content[]{
        return history.map(message => {
            const parts = typeof message.content === 'string'
                ? [{text: message.content}]
                : this.mapContentParts(message.content)

            if(message.role === "assistant"){
                return {
                    role: "model",
                    parts,
                }
            }

            if(message.role === "system"){
                return {
                    role: "user",
                    parts: [
                        {text: "[SYSTEM]"},
                        ...parts,
                    ],
                }
            }

            return {
                role: "user",
                parts,
            }
        })
    }

    async generateEmbedding({text, model="text-embedding-004"}: {text:string,model?:string }): Promise<number[]> {
        const client = await this.loadClient()
        const response = await client.models.embedContent({
            model,
            contents: text,
        });
        return response.embeddings?.[0]?.values ?? [];
    }

    protected mapTools(tools: IPromptTool[] = []): Array<{functionDeclarations: FunctionDeclaration[]}> {
        if(tools.length === 0){
            return []
        }

        return [{
            functionDeclarations: tools.map(tool => ({
                name: tool.name,
                description: tool.description,
                parametersJsonSchema: tool.parameters ?? this.getDefaultToolParameters(),
            }))
        }]
    }

    protected buildResponseConfig(input: IPromptParams, systemPrompt: string): GenerateContentConfig {
        const config: GenerateContentConfig = {
            systemInstruction: systemPrompt,
        }

        const responseJsonSchema = this.normalizeResponseJsonSchema(input)

        if(responseJsonSchema){
            config.responseMimeType = "application/json"
            config.responseJsonSchema = responseJsonSchema
        }

        if(input.tools && input.tools.length > 0){
            config.tools = this.mapTools(input.tools)
        }

        return config
    }

    protected normalizeResponseJsonSchema(input: IPromptParams){
        if(input.zodSchema){
            return toJSONSchema(input.zodSchema, {
                target: "draft-7",
            })
        }

        if(!input.jsonSchema){
            return undefined
        }

        const jsonSchema: any = input.jsonSchema

        if(jsonSchema.type === "json_schema" && jsonSchema.json_schema?.schema){
            return jsonSchema.json_schema.schema
        }

        return jsonSchema
    }

    protected async buildToolResponseParts(functionCalls: FunctionCall[] = [], tools: IPromptTool[] = []){
        const parts: Part[] = []

        for(const functionCall of functionCalls){
            const toolName = functionCall.name
            const output = await this.executeTool(toolName, functionCall.args, tools)

            parts.push({
                functionResponse: {
                    id: functionCall.id,
                    name: toolName,
                    response: {
                        output,
                    },
                }
            })
        }

        return parts
    }

    protected buildModelFunctionCallContent(functionCalls: FunctionCall[] = []): Content {
        return {
            role: "model",
            parts: functionCalls.map(functionCall => ({
                functionCall,
            }))
        }
    }

    async prompt(input: IPromptParams): Promise<IPromptResponse> {

        const systemPrompt = this.buildSystemPrompt(input)
        const userInput = this.buildUserContent(input)
        const model = this.resolvePromptModel(input, this.model, this.visionModel)
        const startedAt = new Date()
        const startTime = performance.now()
        let tokens = 0
        let inputTokens = 0
        let outputTokens = 0

        try {
            const contents: Content[] = [
                ...this.mapHistory(input.history),
                {role: 'user', parts: userInput},
            ]
            const tools = input.tools ?? []
            const maxIterations = input.toolMaxIterations ?? 5
            const client = await this.loadClient()
            let output: any

            for(let iteration = 0; iteration < maxIterations; iteration++){
                const response = await client.models.generateContent({
                    model,
                    contents,
                    config: this.buildResponseConfig(input, systemPrompt),
                });

                tokens += response.usageMetadata?.totalTokenCount ?? 0
                inputTokens += response.usageMetadata?.promptTokenCount ?? 0
                outputTokens += response.usageMetadata?.candidatesTokenCount ?? 0

                const functionCalls = response.functionCalls ?? []

                if(functionCalls.length === 0){
                    if(response.promptFeedback?.blockReason){
                        throw new Error(`Google AI blocked the prompt: ${response.promptFeedback.blockReason}`)
                    }

                    output = response.text ?? ""
                    break
                }

                contents.push(response.candidates?.[0]?.content ?? this.buildModelFunctionCallContent(functionCalls))
                contents.push({
                    role: "user",
                    parts: await this.buildToolResponseParts(functionCalls, tools),
                })
            }

            if(output === undefined){
                throw new Error(`Tool max iterations reached: ${maxIterations}`)
            }

            const endTime = performance.now()
            const time = endTime - startTime
            const endedAt = new Date()
            const audio = await this.buildAudio(input, output)

            await this.registerPromptLog(input, {
                model,
                systemPrompt,
                startedAt,
                endedAt,
                inputTokens,
                outputTokens,
                tokens,
                output,
                success: true,
            })

            return {
                output,
                tokens,
                inputTokens,
                outputTokens,
                time,
                ...audio,
            }
        } catch (e: any) {
            const endedAt = new Date()

            await this.registerPromptLog(input, {
                model,
                systemPrompt,
                startedAt,
                endedAt,
                inputTokens,
                outputTokens,
                tokens,
                success: false,
                errorMessage: e?.message,
            })

            throw e
        }
    }

}


export default GoogleAiProvider
export {GoogleAiProvider}
