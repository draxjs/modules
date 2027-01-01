import {AiConfig} from "./config/AiConfig.js";
import {OpenAiConfig} from "./config/OpenAiConfig.js";
import {GoogleAiConfig} from "./config/GoogleAiConfig.js";
import {OllamaAiConfig} from "./config/OllamaAiConfig.js";
import {DeepSeekConfig} from "./config/DeepSeekConfig.js";
import {ElevenLabsTTSConfig} from "./config/ElevenLabsTTSConfig.js";
import {AILogSchema, AILogBaseSchema} from "./schemas/AILogSchema.js";
import {TTSVoiceSchema, TTSVoiceBaseSchema, TTSVoiceProviderSchema} from "./schemas/TTSVoiceSchema.js";
import {TTSRequestSchema, TTSVoiceSettingsSchema} from "./schemas/TTSRequestSchema.js";
import AILogModel from "./models/AILogModel.js";
import TTSVoiceModel from "./models/TTSVoiceModel.js";
import AILogMongoRepository from "./repository/mongo/AILogMongoRepository.js";
import AILogSqliteRepository from "./repository/sqlite/AILogSqliteRepository.js";
import TTSVoiceMongoRepository from "./repository/mongo/TTSVoiceMongoRepository.js";
import TTSVoiceSqliteRepository from "./repository/sqlite/TTSVoiceSqliteRepository.js";
import {OpenAiProviderFactory} from "./factory/ai/OpenAiProviderFactory.js";
import {GoogleAiProviderFactory} from "./factory/ai/GoogleAiProviderFactory.js";
import {OllamaAiProviderFactory} from "./factory/ai/OllamaAiProviderFactory.js";
import {DeepSeekAiProviderFactory} from "./factory/ai/DeepSeekAiProviderFactory.js";
import {AiProviderFactory} from "./factory/ai/AiProviderFactory.js";
import {ElevenLabsTTSProviderFactory} from "./factory/tts/ElevenLabsTTSProviderFactory.js";
import {TTSProviderFactory} from "./factory/tts/TTSProviderFactory.js";
import type {TTSProviderInfo} from "./factory/tts/TTSProviderFactory.js";
import {DraxAgentFactory} from "./factory/DraxAgentFactory.js";
import AILogServiceFactory from "./factory/services/AILogServiceFactory.js";
import TTSVoiceServiceFactory from "./factory/services/TTSVoiceServiceFactory.js";
import {OpenAiProvider} from "./providers/ai/OpenAiProvider.js";
import {GoogleAiProvider} from "./providers/ai/GoogleAiProvider.js";
import {OllamaAiProvider} from "./providers/ai/OllamaAiProvider.js";
import {DeepSeekAiProvider} from "./providers/ai/DeepSeekAiProvider.js";
import {ElevenLabsTTSProvider} from "./providers/tts/ElevenLabsTTSProvider.js";
import {BuilderTool} from "./tools/BuilderTool.js";
import {KnowledgeService} from "./services/KnowledgeService.js";
import {AILogService} from "./services/AILogService.js";
import {TTSVoiceService} from "./services/TTSVoiceService.js";
import {TTSGenericService} from "./services/TTSGenericService.js";
import {PromptAudioService} from "./services/PromptAudioService.js";
import AILogPermissions from "./permissions/AILogPermissions.js";
import AgentPermissions from "./permissions/AgentPermissions.js";
import AgentSessionPermissions from "./permissions/AgentSessionPermissions.js";
import AIPermissions from "./permissions/AIPermissions.js";
import TTSPermissions from "./permissions/TTSPermissions.js";
import TTSVoicePermissions from "./permissions/TTSVoicePermissions.js";
import AILogController from "./controllers/AILogController.js";
import AICrudController from "./controllers/AICrudController.js";
import AIGenericController from "./controllers/AIGenericController.js";
import TTSGenericController from "./controllers/TTSGenericController.js";
import TTSVoiceController from "./controllers/TTSVoiceController.js";
import DraxAgentController from "./controllers/DraxAgentController.js";
import AgentSessionController from "./controllers/AgentSessionController.js";
import AILogRoutes from "./routes/AILogRoutes.js";
import AIRoutes from "./routes/AIRoutes.js";
import TTSRoutes from "./routes/TTSRoutes.js";
import TTSVoiceRoutes from "./routes/TTSVoiceRoutes.js";
import DraxAgentRoutes from "./routes/DraxAgentRoutes.js";
import AgentSessionRoutes from "./routes/AgentSessionRoutes.js";
import {DraxAgent} from "./agents/DraxAgent.js";
import {BuildContextTool} from "./tools/BuildContextTool.js";
import type {IAILogRepository} from "./interfaces/IAILogRepository.js";
import type {ITTSVoiceRepository} from "./interfaces/ITTSVoiceRepository.js";
import type {
    IAIProvider,
    IGenerateImageParams,
    IGenerateImageResponse,
    IPromptContentPart,
    IPromptContentPartImage,
    IPromptContentPartText,
    IPromptAudioParams,
    IPromptAudioResponse,
    IPromptAudioResponseMeta,
    IPromptImage,
    IPromptImageDetail,
    IPromptMessage,
    IPromptMemory,
    IPromptParams,
    IPromptResponse,
    IPromptTool
} from "./interfaces/IAIProvider.js";
import type {
    ITTSParams,
    ITTSProvider,
    ITTSResponse,
    ITTSVoiceSettings,
} from "./interfaces/ITTSProvider.js";
import type {
    TTSRequest,
    TTSVoiceSettings,
} from "./schemas/TTSRequestSchema.js";
import type {
    TTSRequestContext,
} from "./services/TTSGenericService.js";
import type {
    ToolBuilderMethod,
    ToolBuilderOptions,
    ToolBuilderService
} from "./interfaces/IBuilderTool.js";
import type {
    BuildContextToolContext,
    BuildContextToolOptions,
} from "./tools/BuildContextTool.js";
import type {
    DraxAgentControllerOptions
} from "./interfaces/IDraxAgentController.js";
import type {
    DraxAgentFastifyRoutesOptions
} from "./interfaces/IDraxAgentRoutes.js";
import type {
    DraxAgentConfig,
    DraxAgentMessageInput,
    DraxAgentMessageOutput,
    DraxAgentPromptContext,
    DraxAgentSession,
    DraxAgentSessionInput,
    DraxAgentToolBuilder,
    DraxAgentToolBuilderSource,
    DraxAgentToolSource,
    DraxAgentSystemPrompt,
} from "./interfaces/IDraxAgent.js";

export {DraxAgentRouter, DraxAgentRoutingDecisionSchema} from "./agents/DraxAgentRouter.js";
export {DraxAgentError} from "./agents/DraxAgentError.js";
export {AbstractAiProvider} from "./providers/ai/AbstractAiProvider.js";
export {AgentSessionModel} from "./models/AgentSessionModel.js";
export {AgentSessionMongoRepository} from "./repository/mongo/AgentSessionMongoRepository.js";
export {AgentSessionSqliteRepository} from "./repository/sqlite/AgentSessionSqliteRepository.js";
export {AgentSessionService} from "./services/AgentSessionService.js";
export {AgentSessionServiceFactory} from "./factory/services/AgentSessionServiceFactory.js";
export type {IAgentSessionRepository} from "./interfaces/IAgentSessionRepository.js";
export type {IPromptToolNavigation} from "./interfaces/IAIProvider.js";
export {AgentSessionBaseSchema, AgentSessionSchema} from "./schemas/AgentSessionSchema.js";
export type {DraxAgentErrorOptions} from "./agents/DraxAgentError.js";
export type {DraxAgentRoutingDecision} from "./agents/DraxAgentRouter.js";
export type {
    DraxAgentRouterConfig,
    DraxAgentCatalogEntry as DraxAgentRouterCatalogEntry,
} from "./interfaces/IDraxAgentRouter.js";
export type {DraxAgentCatalogEntry, DraxAgentCatalogResponse} from "./interfaces/IDraxAgentController.js";
export type {
    DraxAgentKind,
    DraxAgentRoutingConfig,
    DraxAgentAccessContext,
    DraxAgentAccessConfig,
    DraxAgentTurnError,
    DraxAgentTurnMetrics,
    DraxAgentTurnOutput,
    DraxAgentSessionMessage,
} from "./interfaces/IDraxAgent.js";
export type {
    IAgentSession, IAgentSessionBase, IAgentSessionMessage, IAgentSessionConversationType,
} from "./interfaces/IAgentSession.js";

export type {

    IAILogRepository,
    ITTSVoiceRepository,
    IAIProvider,
    IGenerateImageParams,
    IGenerateImageResponse,
    IPromptParams,
    IPromptMessage,
    IPromptMemory,
    IPromptTool,
    IPromptImage,
    IPromptImageDetail,
    IPromptContentPart,
    IPromptContentPartImage,
    IPromptContentPartText,
    IPromptAudioParams,
    IPromptAudioResponse,
    IPromptAudioResponseMeta,
    IPromptResponse,
    ITTSProvider,
    ITTSParams,
    ITTSResponse,
    ITTSVoiceSettings,
    TTSRequest,
    TTSVoiceSettings,
    TTSRequestContext,
    TTSProviderInfo,
    ToolBuilderMethod,
    ToolBuilderOptions,
    ToolBuilderService,
    BuildContextToolContext,
    BuildContextToolOptions,
    DraxAgentControllerOptions,
    DraxAgentFastifyRoutesOptions,
    DraxAgentConfig,
    DraxAgentMessageInput,
    DraxAgentMessageOutput,
    DraxAgentPromptContext,
    DraxAgentSession,
    DraxAgentSessionInput,
    DraxAgentToolBuilder,
    DraxAgentToolBuilderSource,
    DraxAgentToolSource,
    DraxAgentSystemPrompt,
}

export {
    AiConfig,
    OpenAiConfig,
    GoogleAiConfig,
    OllamaAiConfig,
    DeepSeekConfig,
    ElevenLabsTTSConfig,
    AILogSchema,
    AILogBaseSchema,
    TTSVoiceSchema,
    TTSVoiceBaseSchema,
    TTSVoiceProviderSchema,
    TTSRequestSchema,
    TTSVoiceSettingsSchema,
    AILogModel,
    TTSVoiceModel,
    AILogMongoRepository,
    AILogSqliteRepository,
    TTSVoiceMongoRepository,
    TTSVoiceSqliteRepository,
    OpenAiProviderFactory,
    GoogleAiProviderFactory,
    OllamaAiProviderFactory,
    DeepSeekAiProviderFactory,
    AiProviderFactory,
    ElevenLabsTTSProviderFactory,
    TTSProviderFactory,
    DraxAgentFactory,
    AILogServiceFactory,
    TTSVoiceServiceFactory,
    OpenAiProvider,
    GoogleAiProvider,
    OllamaAiProvider,
    DeepSeekAiProvider,
    ElevenLabsTTSProvider,
    BuilderTool,
    BuildContextTool,
    //Service
    KnowledgeService,
    AILogService,
    TTSVoiceService,
    TTSGenericService,
    PromptAudioService,
    //Permissions
    AILogPermissions,
    AgentPermissions,
    AIPermissions,
    TTSPermissions,
    TTSVoicePermissions,
    AgentSessionPermissions,
    //Controllers
    AILogController,
    AICrudController,
    AIGenericController,
    TTSGenericController,
    TTSVoiceController,
    DraxAgentController,
    AgentSessionController,
    DraxAgent,
    AILogRoutes,
    AIRoutes,
    TTSRoutes,
    TTSVoiceRoutes,
    DraxAgentRoutes,
    AgentSessionRoutes
}
