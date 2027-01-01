import nodemailer from 'nodemailer';

import type {Transporter, SendMailOptions} from "nodemailer";
import type {TransportAuth, TransportGmailConfig, TransportSmtpConfig} from "../interfaces/ITransportConfig.js";


class EmailTransportService {

    transporter: Transporter;
    transporterConfig : TransportGmailConfig | TransportSmtpConfig;

    constructor(type: 'smtp' | 'gmail', config: TransportGmailConfig | TransportSmtpConfig) {
        this.transporterConfig = config;
        switch (type) {
            case 'smtp':
                this.prepareTransportSmtp(config as TransportSmtpConfig);
                break;
            case 'gmail':
                this.prepareTransportGmail(config as TransportGmailConfig);
                break;
            default:
                throw new Error(`Unsupported email service type: ${type}`)
        }
    }


    prepareTransportGmail(config: TransportGmailConfig): any {
        this.transporter = this.createTransporter({
            service: 'gmail',
            auth: this.prepareAuth(config.auth)
        }, config);
    }


    prepareTransportSmtp(config: TransportSmtpConfig): any {
        //Nodemailer replaces the host, port and secure options with those of the service
        const server = config.service && !config.host
            ? {service: config.service}
            : {host: config.host, port: config.port, secure: config.secure};

        this.transporter = this.createTransporter({
            ...server,
            ignoreTLS: config.ignoreTLS,
            auth: this.prepareAuth(config.auth)
        }, config);
    }


    private prepareAuth(auth: TransportAuth | null) {
        if (auth?.type === 'oauth2') {
            return {...auth};
        }
        return auth?.user && auth?.pass ? {type: 'login', user: auth.user, pass: auth.pass} : undefined;
    }


    private createTransporter(options: Record<string, any>, {rateDelta, rateLimit}: TransportGmailConfig | TransportSmtpConfig): Transporter {
        //The rate limit only works with a pool of connections
        if (rateDelta !== undefined || rateLimit !== undefined) {
            //Each connection sends its first email before checking the limit: there cannot be more connections than emails allowed
            options = {...options, pool: true, maxConnections: Math.min(rateLimit || 5, 5), rateDelta, rateLimit};
        }
        return nodemailer.createTransport(options);
    }


    async sendEmail(options: SendMailOptions): Promise<any> {

        if(!this.transporter){
            throw new Error('Transporter is not initialized')
        }

        if(!options.to){
            throw new Error('No recipient provided')
        }

        if(!options.html && !options.text){
            throw new Error('Either HTML or TEXT content is required')
        }

        if(!options.subject){
            throw new Error('No subject provided')
        }

        return this.transporter.sendMail({
            ...options,
            from: options.from || this.transporterConfig.from || this.transporterConfig.auth?.user
        });
    }

}

export default EmailTransportService
export {EmailTransportService}
