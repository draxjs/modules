interface TransportLoginAuth {
    type?: 'login';
    user: string;
    pass: string;
}

interface TransportOAuth2Auth {
    type: 'oauth2';
    user: string;
    clientId?: string;
    clientSecret?: string;
    refreshToken?: string;
    accessToken?: string;
}

type TransportAuth = TransportLoginAuth | TransportOAuth2Auth;

interface TransportSmtpConfig {
    /** Well-known Nodemailer provider, such as SendGrid. It is only used without host */
    service?: string;
    host?: string;
    port?: number;
    secure?: boolean;
    ignoreTLS?: boolean;
    rateDelta?: number;
    rateLimit?: number;
    /** Default sender. Without it, the auth user is used */
    from?: string;
    auth: TransportAuth | null;
}

interface TransportGmailConfig {
    auth: TransportAuth;
    rateDelta?: number;
    rateLimit?: number;
    /** Default sender. Without it, the auth user is used */
    from?: string;
}


export type {TransportSmtpConfig, TransportGmailConfig, TransportAuth, TransportLoginAuth, TransportOAuth2Auth}
