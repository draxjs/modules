import {DraxConfig} from "@drax/common-back";
import {EmailLayoutConfig, EmailLayoutServiceFactory, EmailTransportConfig, EmailTransportServiceFactory} from "../../src/index.js";

/** Replaces every EMAIL_* variable and discards the instances created with the previous ones. */
function setEmailEnv(env: Record<string, string> = {}) {
    for (const key of [...Object.values(EmailTransportConfig), ...Object.values(EmailLayoutConfig)]) {
        delete process.env[key];
        DraxConfig.set(key, undefined);
    }
    Object.assign(process.env, env);
    (EmailTransportServiceFactory as any).service = undefined;
    (EmailLayoutServiceFactory as any).service = undefined;
}

export {setEmailEnv}
