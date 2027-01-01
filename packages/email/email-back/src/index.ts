import EmailTransportConfig from "./config/EmailTransportConfig.js";
import EmailLayoutConfig from "./config/EmailLayoutConfig.js";
import EmailTransportService from "./services/EmailTransportService.js";
import EmailLayoutService from "./services/EmailLayoutService.js";
import EmailTransportServiceFactory from "./factory/EmailTransportServiceFactory.js";
import EmailLayoutServiceFactory from "./factory/EmailLayoutServiceFactory.js";

import type {IEmailLayout} from "./interfaces/IEmailLayout.js"
import type {TransportAuth, TransportGmailConfig, TransportLoginAuth, TransportOAuth2Auth, TransportSmtpConfig} from "./interfaces/ITransportConfig.js"

export type {
    IEmailLayout,
    TransportAuth,
    TransportGmailConfig,
    TransportLoginAuth,
    TransportOAuth2Auth,
    TransportSmtpConfig,
}


export {
    EmailTransportConfig,
    EmailLayoutConfig,
    EmailTransportServiceFactory,
    EmailTransportService,
    EmailLayoutServiceFactory,
    EmailLayoutService,
}
