---
outline: [2, 2]
---

# Variables de entorno

Todas las variables que lee Drax, por módulo. Solo hacen falta las de los módulos que uses.

Cargá el `.env` **antes** de importar los packages. Un cambio requiere reiniciar el proceso y, en las `VITE_*`, volver a compilar.

Para arrancar alcanza con cuatro:

```bash
DRAX_DB_ENGINE=mongo
DRAX_MONGO_URI=mongodb://127.0.0.1:27017/mi-app
DRAX_JWT_SECRET=un-texto-largo-y-secreto
DRAX_APIKEY_SECRET=otro-texto-largo-y-secreto
```

## Base

| Variable | Qué controla | Por defecto |
| --- | --- | --- |
| `DRAX_DB_ENGINE` | Motor: `mongo` o `sqlite` | Obligatoria |
| `DRAX_MONGO_URI` | Conexión a MongoDB | Obligatoria con `mongo` |
| `DRAX_SQLITE_FILE` | Archivo de SQLite | Obligatoria con `sqlite` |
| `DRAX_BASE_URL` | Dominio público, para enlaces y archivos | URL relativas |
| `DRAX_CACHE_TTL` | Vida de la cache, en milisegundos | `10000` |
| `DRAX_CACHE_REDIS_URL` | Activa Redis | En memoria |

## Archivos

| Variable | Qué controla | Por defecto |
| --- | --- | --- |
| `DRAX_FILE_DIR` | Carpeta de los archivos | `files` |
| `DRAX_MAX_UPLOAD_SIZE` | Tamaño máximo, en bytes | `5242880` (5 MB). En las importaciones de Dynamic, 10 MB |
| `DRAX_FILE_METADATA` | Registra los archivos en la base. Se desactiva con `false` | Activo |
| `DRAX_AVATAR_DIR` | Subcarpeta de avatares | `avatar` |

## Identity

| Variable | Qué controla | Por defecto |
| --- | --- | --- |
| `DRAX_JWT_SECRET` | Firma de los JWT | Obligatoria |
| `DRAX_JWT_EXPIRATION` | Duración del JWT | `1h` |
| `DRAX_JWT_ISSUER` | Emisor del JWT | `DRAX` |
| `DRAX_APIKEY_SECRET` | Firma de las API keys. Cambiarla invalida las existentes | Obligatoria si se usan |
| `DRAX_VERIFY_IP` | Aplica los límites de IP de las API keys | `true` |
| `DRAX_APIKEY_CACHE_TTL` | Cache de API keys, en milisegundos | `10000` |
| `DRAX_RBAC_CACHE_TTL` | Cache de roles, en milisegundos | `10000` |
| `DRAX_REMEMBER_ME_ENABLED` | Sesiones recordadas, solo con `true` | Apagado |
| `DRAX_REFRESH_TOKEN_TTL_SECONDS` | Duración de la sesión recordada | `2592000` (30 días) |
| `DRAX_DEFAULT_ROLE` | Nombre del rol para el registro público | Obligatoria si se usa |
| `DRAX_REGISTRATION_TENANT_ENABLED` | Cada registro crea su organización | `false` |
| `DRAX_EMAIL_VERIFICATION_TTL_SECONDS` | Vigencia del enlace de verificación | `86400` (1 día) |
| `DRAX_EMAIL_VERIFICATION_RESEND_COOLDOWN_SECONDS` | Espera entre reenvíos | `60` |
| `DRAX_PASSWORD_RECOVERY_TTL_SECONDS` | Vigencia del enlace de recuperación | `3600` (1 hora) |

### Política de contraseñas

| Variable | Qué controla | Por defecto |
| --- | --- | --- |
| `PASSWORD_POLICY_MIN_LENGTH` | Largo mínimo | `6` |
| `PASSWORD_POLICY_MAX_LENGTH` | Largo máximo | `64` |
| `PASSWORD_POLICY_REQUIRE_UPPERCASE` | Exige mayúsculas | `false` |
| `PASSWORD_POLICY_REQUIRE_LOWERCASE` | Exige minúsculas | `false` |
| `PASSWORD_POLICY_REQUIRE_NUMBER` | Exige números | `false` |
| `PASSWORD_POLICY_REQUIRE_SPECIAL_CHAR` | Exige caracteres especiales | `false` |
| `PASSWORD_POLICY_ALLOWED_SPECIAL_CHARS` | Cuáles se aceptan | |
| `PASSWORD_POLICY_DISALLOW_SPACES` | Rechaza espacios | `true` |
| `PASSWORD_POLICY_PREVENT_REUSE` | Cuántas anteriores se rechazan | `3` |
| `PASSWORD_POLICY_EXPIRATION_DAYS` | Vencimiento, solo informativo | Sin vencimiento |

## LDAP

| Variable | Qué controla | Por defecto |
| --- | --- | --- |
| `DRAX_LDAP_ENABLED` | Activa el módulo | `false` |
| `DRAX_LDAP_URL` | Servidor, con `ldap://` o `ldaps://` | Obligatoria si está activo |
| `DRAX_LDAP_USERS_DN` | Base de los usuarios | Obligatoria si está activo |
| `DRAX_LDAP_GROUPS_DN` | Base de los grupos | Obligatoria si está activo |
| `DRAX_LDAP_RDN_ATTRIBUTE` | Atributo del usuario en el DN: `cn` o `uid` | `cn` |
| `DRAX_LDAP_STARTTLS` | Cifra una conexión `ldap://` | `false` |
| `DRAX_LDAP_ROLE_MAPPING` | JSON `{"grupo":"Rol"}`. Si no la usás, quitala | Sin mapeo |
| `DRAX_LDAP_DEFAULT_ROLE` | Rol si ningún grupo coincide | |
| `DRAX_LDAP_DEFAULT_TENANT` | Tenant para quien no tiene | |
| `DRAX_LDAP_DEBUG` | Registra también las etapas exitosas | `false` |

## Email

### Envío

| Variable | Qué controla | Por defecto |
| --- | --- | --- |
| `EMAIL_TYPE` | `smtp` o `gmail` | Obligatoria |
| `EMAIL_FROM` | Remitente | `EMAIL_AUTH_USERNAME` |
| `EMAIL_HOST` | Servidor SMTP | `localhost` |
| `EMAIL_PORT` | Puerto | `587`, o `465` si es seguro |
| `EMAIL_SECURE` | Cifra desde el inicio de la conexión | Solo con el puerto 465 |
| `EMAIL_IGNORE_TLS` | Impide cifrar la conexión | `false` |
| `EMAIL_SERVICE` | Proveedor conocido, como `SendGrid`, en lugar de `EMAIL_HOST` | |
| `EMAIL_AUTH_TYPE` | `login` u `oauth2` | `login` |
| `EMAIL_AUTH_USERNAME` | Usuario | Obligatoria con `gmail` u `oauth2` |
| `EMAIL_AUTH_PASSWORD` | Contraseña. En Gmail, una de aplicación | Obligatoria con `gmail` y `login` |
| `EMAIL_AUTH_CLIENT_ID`, `EMAIL_AUTH_CLIENT_SECRET`, `EMAIL_AUTH_REFRESH_TOKEN` | Credenciales de OAuth2 | |
| `EMAIL_AUTH_ACCESS_TOKEN` | Token ya emitido. Solo, deja de servir al vencer | |
| `EMAIL_RATE_LIMIT` | Máximo de correos por período | Sin límite |
| `EMAIL_RATE_DELTA` | Duración del período, en milisegundos | `1000` |

### Plantilla

| Variable | Qué controla | Por defecto |
| --- | --- | --- |
| `EMAIL_HEADER_TITLE` | Título | Vacío |
| `EMAIL_HEADER_LOGO`, `EMAIL_HEADER_IMAGE` | URL pública del logo o de una imagen ancha | Vacías |
| `EMAIL_HEADER_CENTERED` | Centra el encabezado | `true` |
| `EMAIL_HEADER_COLOR` | Color del título | `#333333` |
| `EMAIL_HEADER_BGCOLOR`, `EMAIL_FOOTER_BGCOLOR` | Colores de fondo | `#f4f4f4` |
| `EMAIL_HEADER_TITLE_STYLE`, `EMAIL_HEADER_LOGO_STYLE`, `EMAIL_HEADER_IMAGE_STYLE` | CSS de cada elemento | |
| `EMAIL_FOOTER_COPYRIGHT` | Texto después de © y el año | Un ejemplo en inglés |
| `EMAIL_FOOTER_CONTENT`, `EMAIL_FOOTER_UNSUBSCRIBE` | HTML adicional del pie | Vacíos |
| `EMAIL_BODYSTYLE` | CSS del cuerpo | Arial, fondo `#fcfcfc` |
| `EMAIL_MAXWIDTH` | Ancho máximo | `800px` |

## Recovery

| Variable | Qué controla | Por defecto |
| --- | --- | --- |
| `RECOVERY_ENABLED` | Activa el módulo | Desactivado |
| `RECOVERY_NAME` | Nombre del proyecto. Los archivos a restaurar deben empezar con él | Obligatoria |
| `RECOVERY_MASTER_PASSWORD` | Contraseña maestra | Obligatoria |
| `RECOVERY_MAX_UPLOAD_BYTES` | Tamaño máximo a restaurar | `1073741824` (1 GB) |
| `MONGO_URI` | Si está definida, se usa en lugar de `DRAX_MONGO_URI` | |

Recovery exige además `DRAX_FILE_DIR` para copiar archivos: acá no tiene valor por defecto.

## AI

| Variable | Qué controla | Por defecto |
| --- | --- | --- |
| `AI_PROVIDER` | `OpenAi`, `GoogleAi`, `OllamaAi` o `DeepSeek` | `OpenAi` |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | Acceso y modelo de OpenAI | Obligatorias si se usa |
| `GOOGLE_AI_API_KEY`, `GOOGLE_AI_MODEL` | Acceso y modelo de Google | Obligatorias si se usa |
| `DEEPSEEK_API_KEY`, `DEEPSEEK_MODEL` | Acceso y modelo de DeepSeek | Obligatorias si se usa |
| `DEEPSEEK_BASE_URL` | Dirección de la API | `https://api.deepseek.com` |
| `OLLAMA_AI_MODEL` | Modelo de Ollama | Obligatoria si se usa |
| `OLLAMA_AI_BASE_URL` | Servidor de Ollama | `http://localhost:11434` |
| `OLLAMA_AI_EMBEDDING_MODEL` | Modelo de embeddings | El principal |
| `OPENAI_VISION_MODEL`, `GOOGLE_AI_VISION_MODEL`, `OLLAMA_AI_VISION_MODEL`, `DEEPSEEK_VISION_MODEL` | Modelo para pedidos con imágenes | El principal |
| `OPENAI_IMAGE_MODEL`, `GOOGLE_AI_IMAGE_MODEL` | Modelo que genera imágenes | |
| `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID` | Acceso y voz de ElevenLabs | Obligatorias si se usa |
| `ELEVENLABS_MODEL` | Modelo de voz | `eleven_multilingual_v2` |
| `ELEVENLABS_OUTPUT_FORMAT` | Formato del audio | `mp3_44100_128` |
| `ELEVENLABS_BASE_URL` | Dirección de la API | `https://api.elevenlabs.io` |

## Frontend

Se fijan al compilar.

| Variable | Qué controla | Por defecto |
| --- | --- | --- |
| `VITE_HTTP_TRANSPORT` | `REST` o `GRAPHQL`. GraphQL cubre solo una parte | `REST` |
| `VITE_DRAX_REMEMBER_ME_ENABLED` | Muestra «recordarme». Activalo también en el back | Apagado |
| `VITE_DRAX_TENANT` | Con `ENABLE`, muestra el tenant en el CRUD de usuarios | |
| `VITE_DRAX_USER_ROLE_DASHBOARD` | Con `ENABLE`, muestra los usuarios por rol | |
| `VITE_TITLE_MAIN`, `VITE_TITLE_SEC` | Título del login | `DRAX`, `SUITE` |

## Del scaffold

Estas no son de los packages, sino de la aplicación de ejemplo:

| Variable | Qué controla | Por defecto |
| --- | --- | --- |
| `DRAX_PORT` | Puerto de la API | `8080` |
| `GOOGLE_CLIENT_ID`, `VITE_GOOGLE_CLIENT_ID` | Login con Google, en el back y en el front | |
| `VITE_NOTIFICATIONS` | Con `ENABLE`, activa las notificaciones | |
