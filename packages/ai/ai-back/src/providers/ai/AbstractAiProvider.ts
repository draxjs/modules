import {BadRequestError} from "@drax/common-back";
import type {IAILogBase} from "@drax/ai-share";
import type {
    IAIProvider,
    IGenerateImageParams,
    IGenerateImageResponse,
    IPromptParams,
    IPromptResponse,
    IPromptTool,
} from "../../interfaces/IAIProvider.js";
import type {AILogService} from "../../services/AILogService.js";
import PromptAudioService from "../../services/PromptAudioService.js";
import {registerAILog} from "../../utils/registerAILog.js";

type PromptLogParams = {
    model: string,
    systemPrompt: string,
    startedAt: Date,
    endedAt?: Date,
    inputTokens?: number,
    outputTokens?: number,
    tokens?: number,
    output?: unknown,
    success: boolean,
    errorMessage?: string,
}

type ImageUsage = Pick<IAILogBase, "tokens" | "inputTokens" | "outputTokens">

abstract class AbstractAiProvider implements IAIProvider {
    protected readonly providerName: string
    protected _aiLogService?: AILogService

    protected constructor(providerName: string, aiLogService?: AILogService) {
        this.providerName = providerName
        this._aiLogService = aiLogService
    }

    abstract prompt(input: IPromptParams): Promise<IPromptResponse>

    protected buildSystemPrompt(input: IPromptParams){
        if(!input.systemPrompt){
            throw new Error("systemPrompt required")
        }

        let systemPrompt = input.systemPrompt

        if(input.memory && input.memory.length > 0){
            systemPrompt += `\n\n ${input.memoryHeader ?? '[MEMORIA]'}\n ${input.memory.map(m => `${m.key}: ${m.value}`).join('\n')}`
        }

        if(input.knowledgeBase && input.knowledgeBase.length > 0){
            systemPrompt += `\n\n${input.knowledgeBaseHeader ?? '[BASE DE CONOCIMIENTO]'}\n ${input.knowledgeBase.join('\n')}`
        }

        return systemPrompt
    }

    protected resolvePromptModel(input: IPromptParams, model: string, visionModel?: string){
        return input.model ?? (this.hasImageInput(input) ? visionModel ?? model : model)
    }

    protected getDefaultToolParameters(){
        return {
            type: "object",
            properties: {},
            additionalProperties: false,
        }
    }

    protected findToolOrThrow(toolName: string | undefined, tools: IPromptTool[] = []){
        const tool = tools.find(t => t.name === toolName)

        if(!tool){
            throw new BadRequestError(`Tool not found: ${toolName}`)
        }

        return tool
    }

    protected parseToolArguments(args: string | object | undefined){
        if(!args){
            return {}
        }

        if(typeof args === "object"){
            return args
        }

        try{
            return JSON.parse(args)
        }catch(e){
            throw new BadRequestError(`Invalid tool arguments: ${args}`)
        }
    }

    /** A failed tool is reported to the model as its result, so it can correct the call or explain the problem. */
    protected async executeTool(toolName: string | undefined, args: string | object | undefined, tools: IPromptTool[] = []){
        try{
            const tool = this.findToolOrThrow(toolName, tools)
            return await tool.execute(this.parseToolArguments(args))
        }catch(e: any){
            console.error("[drax-ai] tool:error", {tool: toolName, name: e?.name, message: e?.message})
            return {error: this.describeToolError(e)}
        }
    }

    /** Only messages that Drax would also send to an HTTP client may reach the model. */
    protected describeToolError(e: any): string {
        if(e?.name === "ZodError" && Array.isArray(e.issues)){
            return `Validation error: ${e.issues.map((issue: any) => `${issue.path?.join(".")}: ${issue.message}`).join(", ")}`
        }

        if(e?.statusCode < 500 && typeof e?.body?.message === "string"){
            return e.body.message
        }

        return "Tool execution failed. The operation may not have been completed."
    }

    /** The answer already exists and was paid for: an audio failure must not discard it. */
    protected async buildAudio(input: IPromptParams, output: unknown): Promise<Pick<IPromptResponse, "audio" | "audioError">> {
        try{
            const audio = await PromptAudioService.build(input, output)
            return audio ? {audio} : {}
        }catch(e: any){
            console.error("[drax-ai] audio:error", {name: e?.name, message: e?.message})
            return {audioError: "Unable to generate the response audio"}
        }
    }

    protected async withImageLog(
        input: IGenerateImageParams,
        model: string,
        generate: (usage: ImageUsage) => Promise<IGenerateImageResponse>,
    ): Promise<IGenerateImageResponse> {
        const startedAt = new Date()
        const usage: ImageUsage = {}
        const register = (result: Pick<IAILogBase, "success" | "output" | "errorMessage">) => {
            const endedAt = new Date()
            const responseTimeMS = endedAt.getTime() - startedAt.getTime()
            return registerAILog(this._aiLogService, {
                provider: this.providerName,
                model,
                operationTitle: input.operationTitle ?? "generate-image",
                operationGroup: input.operationGroup ?? "generate-image",
                ip: input.ip,
                userAgent: input.userAgent,
                input: JSON.stringify({prompt: input.prompt}),
                ...usage,
                startedAt,
                endedAt,
                responseTime: `${responseTimeMS}ms`,
                responseTimeMS,
                tenant: input.tenant,
                user: input.user,
                ...result,
            })
        }

        try{
            const response = await generate(usage)
            // The images themselves are not stored, only their description.
            await register({
                success: true,
                output: JSON.stringify({images: response.images.map(image => ({contentType: image.contentType}))}),
            })
            return response
        }catch(e: any){
            await register({success: false, errorMessage: e?.message})
            throw e
        }
    }

    protected serializeToolOutput(output: unknown){
        if(typeof output === "string"){
            return output
        }

        if(output === undefined){
            return ""
        }

        return JSON.stringify(output)
    }

    protected hasImageInput(input: IPromptParams){
        if(input.userImages && input.userImages.length > 0){
            return true
        }

        if(input.userContent?.some(part => part.type === 'image')){
            return true
        }

        return input.history?.some(message =>
            Array.isArray(message.content) && message.content.some(part => part.type === 'image')
        ) ?? false
    }

    protected serializePromptInput(input: IPromptParams, systemPrompt: string){
        return JSON.stringify({
            systemPrompt,
            history: input.history,
            userInput: input.userInput,
            userContent: input.userContent,
            memory: input.memory,
            knowledgeBase: input.knowledgeBase,
            tools: input.tools?.map(tool => ({
                name: tool.name,
                description: tool.description,
                parameters: tool.parameters,
            })),
        })
    }

    protected serializePromptOutput(output: unknown){
        if (typeof output === "string") {
            return output
        }

        if (output === null || output === undefined) {
            return undefined
        }

        return JSON.stringify(output)
    }

    protected buildLogPayload(input: IPromptParams, params: PromptLogParams): IAILogBase {
        const responseTimeMS = params.endedAt
            ? params.endedAt.getTime() - params.startedAt.getTime()
            : undefined

        return {
            provider: this.providerName,
            model: params.model,
            operationTitle: input.operationTitle,
            operationGroup: input.operationGroup,
            ip: input.ip,
            userAgent: input.userAgent,
            input: this.serializePromptInput(input, params.systemPrompt),
            inputImages: input.userImages?.map(image => ({
                url: image.url,
            })) ?? input.userContent
                ?.filter(part => part.type === "image")
                .map(part => ({
                    url: part.imageUrl,
                })),
            inputFiles: input.inputFiles,
            inputTokens: params.inputTokens,
            outputTokens: params.outputTokens,
            tokens: params.tokens,
            startedAt: params.startedAt,
            endedAt: params.endedAt,
            responseTime: responseTimeMS !== undefined ? `${responseTimeMS}ms` : undefined,
            responseTimeMS,
            output: this.serializePromptOutput(params.output),
            success: params.success,
            errorMessage: params.errorMessage,
            tenant: input.tenant,
            user: input.user,
        }
    }

    protected async registerPromptLog(input: IPromptParams, params: PromptLogParams){
        await registerAILog(this._aiLogService, this.buildLogPayload(input, params))
    }
}

export default AbstractAiProvider
export {AbstractAiProvider}
