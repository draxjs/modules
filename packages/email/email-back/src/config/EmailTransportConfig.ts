enum EmailTransportConfig {
    type = "EMAIL_TYPE",
    service = "EMAIL_SERVICE",
    smtpHost = "EMAIL_HOST",
    smtpPort = "EMAIL_PORT",
    authType = "EMAIL_AUTH_TYPE",
    authUsername = "EMAIL_AUTH_USERNAME",
    authPassword = "EMAIL_AUTH_PASSWORD",
    authClientId = "EMAIL_AUTH_CLIENT_ID",
    authClientSecret = "EMAIL_AUTH_CLIENT_SECRET",
    authRefreshToken = "EMAIL_AUTH_REFRESH_TOKEN",
    authAccessToken = "EMAIL_AUTH_ACCESS_TOKEN",
    from = "EMAIL_FROM",
    secure = "EMAIL_SECURE",
    ignoreTLS = "EMAIL_IGNORE_TLS",
    rateDelta="EMAIL_RATE_DELTA",
    rateLimit="EMAIL_RATE_LIMIT"
}

export default EmailTransportConfig;
export {EmailTransportConfig};
