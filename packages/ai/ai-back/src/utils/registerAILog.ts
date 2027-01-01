import type {IAILogBase} from "@drax/ai-share";
import type {AILogService} from "../services/AILogService.js";

/** Best effort: a failure to write the log never affects the operation being logged. */
async function registerAILog(service: AILogService | undefined, payload: IAILogBase): Promise<void> {
    if (!service) {
        return
    }

    try {
        await service.create(payload)
    } catch (e: any) {
        console.error("Error registerAILog", {
            name: e?.name,
            message: e?.message,
            stack: e?.stack,
        })
    }
}

export default registerAILog
export {registerAILog}
