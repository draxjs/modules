import {afterEach, beforeEach, describe, expect, test, vi} from "vitest";
import {EmailTransportService, EmailTransportServiceFactory} from "../src/index.js";
import {startSmtpServer} from "./helpers/smtpServer.js";
import type {SmtpServer} from "./helpers/smtpServer.js";
import {setEmailEnv} from "./helpers/emailEnv.js";

const baseMail = {to: 'to@example.com', subject: 'the subject', html: '<p>Hi</p>'};
const auth = {EMAIL_AUTH_USERNAME: 'user@example.com', EMAIL_AUTH_PASSWORD: 'secret'};

let mail: typeof baseMail;
let server: SmtpServer;
let services: EmailTransportService[] = [];

function useEnv(env: Record<string, string>) {
    setEmailEnv({EMAIL_TYPE: 'smtp', EMAIL_HOST: '127.0.0.1', EMAIL_PORT: String(server.port), ...env});
    return track(EmailTransportServiceFactory.instance);
}

function track(service: EmailTransportService) {
    services.push(service);
    return service;
}

const smtpConfig = () => ({host: '127.0.0.1', port: server.port, secure: false, ignoreTLS: false});
const transportOf = (service: EmailTransportService) => (service.transporter as any).transporter;
const authCommand = () => server.commands.find(command => command.startsWith('AUTH')) ?? '';

beforeEach(async () => {
    mail = {...baseMail};
    server = await startSmtpServer();
});

afterEach(async () => {
    services.forEach(service => service.transporter.close());
    services = [];
    setEmailEnv();
    await server.close();
});

describe("Email transport connection", () => {

    test("EMAIL_SECURE=false connects without TLS", async () => {
        await useEnv({...auth, EMAIL_SECURE: 'false'}).sendEmail(mail);
        expect(server.messages).toHaveLength(1);
    });

    test("EMAIL_SECURE=true connects with TLS", async () => {
        await expect(useEnv({...auth, EMAIL_SECURE: 'true'}).sendEmail(mail)).rejects.toThrow();
        await vi.waitFor(() => expect(server.commands).toEqual(['<TLS>']));
    });

    test.each([{}, {EMAIL_IGNORE_TLS: 'false'}])("upgrades to TLS before sending the password: %o", async env => {
        await server.close();
        server = await startSmtpServer({startTls: true});
        //The test server does not complete the handshake, so the email is not sent
        await expect(useEnv({...auth, ...env}).sendEmail(mail)).rejects.toThrow();
        expect(server.commands).toContain('STARTTLS');
        expect(authCommand()).toBe('');
    });

    test("EMAIL_IGNORE_TLS=true does not upgrade to TLS", async () => {
        await server.close();
        server = await startSmtpServer({startTls: true});
        await useEnv({...auth, EMAIL_IGNORE_TLS: 'true'}).sendEmail(mail);
        expect(server.commands).not.toContain('STARTTLS');
        expect(server.messages).toHaveLength(1);
    });

    test("EMAIL_SERVICE sets the server of a known provider", () => {
        setEmailEnv({EMAIL_TYPE: 'smtp', EMAIL_SERVICE: 'SendGrid', ...auth});
        expect(transportOf(track(EmailTransportServiceFactory.instance)).options.host).toBe('smtp.sendgrid.net');
    });

    test("EMAIL_HOST takes precedence over EMAIL_SERVICE", async () => {
        await useEnv({...auth, EMAIL_SERVICE: 'SendGrid'}).sendEmail(mail);
        expect(server.messages).toHaveLength(1);
    });

    test("rejects an unsupported type", () => {
        setEmailEnv({EMAIL_TYPE: 'other'});
        expect(() => EmailTransportServiceFactory.instance).toThrow('Unsupported email service type: other');
    });
});

describe("Email transport rate limit", () => {

    test.each(['smtp', 'gmail'])("reads the variables with %s", type => {
        const service = useEnv({...auth, EMAIL_TYPE: type, EMAIL_RATE_LIMIT: '5', EMAIL_RATE_DELTA: '2000'});
        expect(transportOf(service).name).toBe('SMTP (pool)');
        expect(transportOf(service)._rateLimit).toMatchObject({limit: 5, delta: 2000});
    });

    test("spreads the emails over time", async () => {
        const service = useEnv({...auth, EMAIL_RATE_LIMIT: '1', EMAIL_RATE_DELTA: '300'});
        const start = Date.now();
        await Promise.all([service.sendEmail(mail), service.sendEmail(mail), service.sendEmail(mail)]);
        expect(server.messages).toHaveLength(3);
        expect(Date.now() - start).toBeGreaterThanOrEqual(500);
    });

    test("does not use a pool without the variables", () => {
        expect(transportOf(useEnv(auth)).name).toBe('SMTP');
    });
});

describe("Email transport authentication", () => {

    test("sends user and password", async () => {
        await useEnv(auth).sendEmail(mail);
        expect(Buffer.from(authCommand().replace('AUTH PLAIN ', ''), 'base64').toString()).toBe('\0user@example.com\0secret');
    });

    test("EMAIL_AUTH_TYPE=oauth2 sends the access token", async () => {
        await useEnv({
            EMAIL_AUTH_TYPE: 'oauth2', EMAIL_AUTH_USERNAME: 'user@example.com', EMAIL_AUTH_ACCESS_TOKEN: 'token'
        }).sendEmail(mail);
        expect(Buffer.from(authCommand().replace('AUTH XOAUTH2 ', ''), 'base64').toString())
            .toBe('user=user@example.com\x01auth=Bearer token\x01\x01');
    });

    test.each(['smtp', 'gmail'])("passes the oauth2 refresh credentials with %s", type => {
        const service = useEnv({
            EMAIL_TYPE: type, EMAIL_AUTH_TYPE: 'oauth2', EMAIL_AUTH_USERNAME: 'user@example.com',
            EMAIL_AUTH_CLIENT_ID: 'id', EMAIL_AUTH_CLIENT_SECRET: 'client-secret', EMAIL_AUTH_REFRESH_TOKEN: 'refresh'
        });
        expect(transportOf(service).auth.oauth2.options).toMatchObject({
            user: 'user@example.com', clientId: 'id', clientSecret: 'client-secret', refreshToken: 'refresh'
        });
    });

    test("auth null connects without authentication and without sender", async () => {
        await track(new EmailTransportService('smtp', {...smtpConfig(), auth: null})).sendEmail(mail);
        expect(authCommand()).toBe('');
        expect(server.messages).toHaveLength(1);
    });
});

describe("Email transport sender", () => {

    test("uses the account user by default", async () => {
        await useEnv(auth).sendEmail(mail);
        expect(server.messages[0]).toContain('From: user@example.com');
    });

    test("EMAIL_FROM takes precedence over the account user", async () => {
        await useEnv({...auth, EMAIL_AUTH_USERNAME: 'apikey', EMAIL_FROM: 'My App <app@example.com>'}).sendEmail(mail);
        expect(server.messages[0]).toContain('From: My App <app@example.com>');
        expect(server.commands).toContain('MAIL FROM:<app@example.com>');
    });

    test("the sender of the email takes precedence over EMAIL_FROM", async () => {
        await useEnv({...auth, EMAIL_FROM: 'app@example.com'}).sendEmail({...mail, from: 'other@example.com'});
        expect(server.messages[0]).toContain('From: other@example.com');
    });

    test("does not modify the received options", async () => {
        await useEnv(auth).sendEmail(mail);
        expect(mail).toEqual(baseMail);
    });
});

describe("Email transport validation", () => {

    test.each([
        [{...baseMail, to: undefined}, 'No recipient provided'],
        [{...baseMail, html: undefined}, 'Either HTML or TEXT content is required'],
        [{...baseMail, subject: undefined}, 'No subject provided'],
    ])("rejects the promise: %o", async (options, message) => {
        const service = useEnv(auth);
        let result: Promise<any> | undefined;
        expect(() => {
            result = service.sendEmail(options);
            result.catch(() => undefined);
        }).not.toThrow();
        await expect(result).rejects.toThrow(message);
    });
});
