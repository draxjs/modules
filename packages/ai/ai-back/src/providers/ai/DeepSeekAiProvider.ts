import {toJSONSchema} from "zod";
import {BadRequestError} from "@drax/common-back";
import type {
    IPromptContentPart,
    IPromptMessage,
    IPromptParams,
    IPromptResponse,
    IPromptTool
} from "../../interfaces/IAIProvider.js";
import type {AILogService} from "../../services/AILogService.js";
import AbstractAiProvider from "./AbstractAiProvider.js";

class DeepSeekAiProvider extends AbstractAiProvider{
    protected _apiKey: string
    protected _model: any
    protected _baseUrl: string
    protected _visionModel?: string
    protected _client: any

    constructor(apiKey: string, model: string, baseUrl: string = "https://api.deepseek.com", visionModel?: string, aiLogService?: AILogService) {
        if (!apiKey) {
            throw new Error("DeepSeek apiKey required")
        }
        if (!model) {
            throw new Error("DeepSeek model required")
        }
        if (!baseUrl) {
            throw new Error("DeepSeek baseUrl required")
        }

        super("deepseek", aiLogService)

        this._apiKey = apiKey
        this._model = model
        this._baseUrl = baseUrl
        this._visionModel = visionModel
    }

    get model(){
        if(!this._model){
            throw new Error("DeepSeek model not found")
        }
        return this._model;
    }

    get client(){
        if(!this._client){
            throw new Error("DeepSeek client not loaded, call loadClient() first")
        }

        return this._client
    }

    /** The SDK is an optional peer dependency: it is imported only when this provider is used. */
    async loadClient(){
        if(!this._client){
            const {default: OpenAI} = await import("openai")
            this._client = new OpenAI({
                apiKey: this._apiKey,
                baseURL: this._baseUrl,
            });
        }

        return this.client
    }

    protected get visionModel(){
        return this._visionModel
    }

    protected buildUserContent(input: IPromptParams): string | Array<{type: 'text', text: string} | {type: 'image_url', image_url: {url: string, detail?: 'auto' | 'low' | 'high'}}> {
        if(input.userContent && input.userContent.length > 0){
            return this.mapContentParts(input.userContent)
        }

        if(input.userImages && input.userImages.length > 0){
            const content: Array<{type: 'text', text: string} | {type: 'image_url', image_url: {url: string, detail?: 'auto' | 'low' | 'high'}}> = []

            if(input.userInput){
                content.push({type: 'text', text: input.userInput})
            }

            content.push(...input.userImages.map(image => ({
                type: 'image_url' as const,
                image_url: {
                    url: image.url,
                    ...(image.detail ? {detail: image.detail} : {}),
                }
            })))

            return content
        }

        return input.userInput ?? ""
    }

    protected mapContentParts(content: IPromptContentPart[]){
        return content.map(part => {
            if(part.type === 'text'){
                return {
                    type: 'text' as const,
                    text: part.text
                }
            }

            return {
                type: 'image_url' as const,
                image_url: {
                    url: part.imageUrl,
                    ...(part.detail ? {detail: part.detail} : {}),
                }
            }
        })
    }

    protected mapHistory(history: IPromptMessage[] = []){
        return history.map(message => ({
            role: message.role,
            content: typeof message.content === 'string'
                ? message.content
                : this.mapContentParts(message.content)
        }))
    }

    async generateEmbedding({text, model}: {text:string,model:string }): Promise<number[]> {
        if(!model){
            throw new BadRequestError("DeepSeek has no default embedding model, specify one")
        }

        const client = await this.loadClient()
        const response = await client.embeddings.create({
            model: model,
            input: text,
        });
        return response.data[0].embedding;
    }

    protected mapTools(tools: IPromptTool[] = []){
        return tools.map(tool => ({
            type: "function" as const,
            function: {
                name: tool.name,
                description: tool.description,
                parameters: tool.parameters ?? this.getDefaultToolParameters(),
            },
        }))
    }

    protected normalizeJsonSchema(input: IPromptParams){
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

        if(jsonSchema.type === "json_object"){
            return undefined
        }

        return jsonSchema
    }

    protected normalizeResponseFormat(input: IPromptParams){
        if(input.zodSchema || input.jsonSchema){
            return {type: "json_object" as const}
        }

        return undefined
    }

    protected buildDeepSeekSystemPrompt(input: IPromptParams){
        const systemPrompt = this.buildSystemPrompt(input)
        const jsonSchema = this.normalizeJsonSchema(input)

        if(!jsonSchema){
            return systemPrompt
        }

        return `${systemPrompt}

Respond only with valid JSON matching this JSON Schema. Do not wrap the response in markdown or include any extra text.

JSON Schema:
${JSON.stringify(jsonSchema, null, 2)}`
    }

    protected async buildToolMessages(toolCalls: any[] = [], tools: IPromptTool[] = []){
        const toolMessages: any[] = []

        for(const toolCall of toolCalls){
            const toolName = toolCall.function?.name
            const output = await this.executeTool(toolName, toolCall.function?.arguments, tools)

            toolMessages.push({
                role: "tool",
                tool_call_id: toolCall.id,
                content: this.serializeToolOutput(output),
            })
        }

        return toolMessages
    }

    async prompt(input: IPromptParams): Promise<IPromptResponse> {

        const systemPrompt = this.buildDeepSeekSystemPrompt(input)
        const userInput = this.buildUserContent(input)
        const model = this.resolvePromptModel(input, this.model, this.visionModel)
        const startedAt = new Date()
        const startTime = performance.now()
        let tokens = 0
        let inputTokens = 0
        let outputTokens = 0

        try {
            const messages: any[] = [
                {role: 'system', content: systemPrompt},
                ...this.mapHistory(input.history),
                {role: 'user', content: userInput},
            ]
            const tools = input.tools ?? []
            const maxIterations = input.toolMaxIterations ?? 5
            const responseFormat = this.normalizeResponseFormat(input)
            const client = await this.loadClient()
            let output: any

            for(let iteration = 0; iteration < maxIterations; iteration++){
                const chatCompletion = await client.chat.completions.create({
                    messages,

                    ...(responseFormat ? {response_format: responseFormat} : {}),
                    ...(tools.length > 0 ? {tools: this.mapTools(tools)} : {}),
                    model: model,
                });

                tokens += chatCompletion.usage?.total_tokens ?? 0
                inputTokens += chatCompletion.usage?.prompt_tokens ?? 0
                outputTokens += chatCompletion.usage?.completion_tokens ?? 0

                const message = chatCompletion.choices[0].message
                const toolCalls = message.tool_calls ?? []

                if(toolCalls.length === 0){
                    output = message.content ?? ""
                    break
                }

                messages.push(message)
                messages.push(...await this.buildToolMessages(toolCalls, tools))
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

export default DeepSeekAiProvider
export {DeepSeekAiProvider}
