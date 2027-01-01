# ITransportConfig

## Propósito

`TransportSmtpConfig` y `TransportGmailConfig` tipan las opciones del transporte de email.

## TransportSmtpConfig

Incluye:

- `host`, `port`, `secure`, `ignoreTLS`
- `service`, que solo se usa si falta `host`
- `rateDelta`, `rateLimit`
- `from`, remitente por defecto
- `auth`, de tipo `TransportAuth` o `null`

## TransportGmailConfig

Incluye:

- `auth`, de tipo `TransportAuth`
- `rateDelta`, `rateLimit`
- `from`, remitente por defecto

## TransportAuth

- `TransportLoginAuth`: `user` y `pass`
- `TransportOAuth2Auth`: `type: 'oauth2'`, `user`, `clientId`, `clientSecret`, `refreshToken` y `accessToken`
