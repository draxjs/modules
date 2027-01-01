import {DraxConfig} from "@drax/common-back";
import {EmailTransportService} from '../services/EmailTransportService.js'
import EmailTransportConfig from "../config/EmailTransportConfig.js";
import type {TransportAuth, TransportGmailConfig, TransportSmtpConfig} from "../interfaces/ITransportConfig.js";

class EmailTransportServiceFactory {
    private static service: EmailTransportService;

    public static get instance(): EmailTransportService {
        if (!EmailTransportServiceFactory.service) {
            const type = EmailTransportServiceFactory.getType;
            const options = EmailTransportServiceFactory.getOptions;
            EmailTransportServiceFactory.service = new EmailTransportService(type, options);
        }
        return EmailTransportServiceFactory.service;
    }

    public static get getType()  {
        return DraxConfig.getOrLoad(EmailTransportConfig.type)
    }

    private static get auth(): TransportAuth {
        const user = DraxConfig.getOrLoad(EmailTransportConfig.authUsername)

        if (DraxConfig.getOrLoad(EmailTransportConfig.authType)?.toLowerCase() === 'oauth2') {
            return {
                type: 'oauth2',
                user,
                clientId: DraxConfig.getOrLoad(EmailTransportConfig.authClientId),
                clientSecret: DraxConfig.getOrLoad(EmailTransportConfig.authClientSecret),
                refreshToken: DraxConfig.getOrLoad(EmailTransportConfig.authRefreshToken),
                accessToken: DraxConfig.getOrLoad(EmailTransportConfig.authAccessToken),
            }
        }

        return {
            type: 'login',
            user,
            pass: DraxConfig.getOrLoad(EmailTransportConfig.authPassword),
        }
    }

    public static get getOptions(): TransportSmtpConfig | TransportGmailConfig {
        const type = EmailTransportServiceFactory.getType
        const commonOptions = {
            from: DraxConfig.getOrLoad(EmailTransportConfig.from),
            rateDelta: DraxConfig.getOrLoad(EmailTransportConfig.rateDelta, 'number'),
            rateLimit: DraxConfig.getOrLoad(EmailTransportConfig.rateLimit, 'number'),
            auth: EmailTransportServiceFactory.auth,
        }

        switch(type){
            case 'smtp':
                return {
                    ...commonOptions,
                    service: DraxConfig.getOrLoad(EmailTransportConfig.service),
                    host: DraxConfig.getOrLoad(EmailTransportConfig.smtpHost),
                    port: DraxConfig.getOrLoad(EmailTransportConfig.smtpPort, 'number'),
                    secure: DraxConfig.getOrLoad(EmailTransportConfig.secure, 'boolean'),
                    ignoreTLS: DraxConfig.getOrLoad(EmailTransportConfig.ignoreTLS, 'boolean'),
                }
            case 'gmail':
                return commonOptions
            default:
                throw new Error(`Unsupported email service type: ${type}`)
        }
    }
}

export default EmailTransportServiceFactory
export {
    EmailTransportServiceFactory
}
