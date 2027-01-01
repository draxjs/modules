# API REST de Identity

Con la aplicación corriendo, los cuerpos y respuestas exactos están en `/api/docs`. Esta página sirve para ubicarse.

## Enviar la credencial

| Credencial | Header |
| --- | --- |
| JWT | `Authorization: Bearer <token>` |
| API key | `x-api-key: <clave>` |

Enviá una sola por pedido. Un JWT inválido responde 401, y uno vencido, **498**. Una API key inexistente no da error por sí misma: el pedido sigue como anónimo.

## Acceso: `/api/auth`

| Pedido | Qué hace | Acceso |
| --- | --- | --- |
| `POST /login` | `{username, password, rememberMe?}`. Devuelve `accessToken` | Público |
| `POST /refresh` | Cambia el `refreshToken` por tokens nuevos | Público |
| `POST /logout` | Revoca la sesión recordada | Público |
| `GET /me` | Usuario actual, con rol y tenant | Con sesión |
| `POST /switch-tenant` | `{tenantId}`. Devuelve otro `accessToken` | `user:switchTenant` |
| `GET /password-policy` | Requisitos de contraseña | Público |
| `GET /registration-options` | Si el registro pide organización | Público |

## Usuarios: `/api/users`

| Pedido | Qué hace | Acceso |
| --- | --- | --- |
| `GET /`, `/search`, `/group-by`, `/export` | Consultas | `user:view` |
| `POST /`, `PUT /:id`, `DELETE /:id` | Alta, edición y baja | `user:create`, `user:update`, `user:delete` |
| `POST /register` | Registro público | Público |
| `GET /verify-email/:code` | Activa la cuenta | Público |
| `POST /verification/resend` | Reenvía la verificación | Público |
| `POST /password/change` | Cambia la contraseña propia | Con sesión |
| `POST /password/change/:id` | Cambia la de otro usuario | `user:changePassword` |
| `POST /password/recovery/request` | Pide el enlace de recuperación | Público |
| `POST /password/recovery/complete` | `{recoveryCode, newPassword}` | Público |
| `POST /avatar` | Sube el avatar propio | Con sesión |

No existe `GET /api/users/:id`. `PUT` ignora la contraseña: para eso están los endpoints de contraseña.

## Otros recursos

| Recurso | Operaciones | Permisos |
| --- | --- | --- |
| `/api/roles` | CRUD, `/all`, `/name/:name` | `role:*` |
| `/api/permissions` | Catálogo de permisos | `role:permissions` |
| `/api/tenants` | CRUD | `tenant:*` |
| `/api/user-api-keys` | Listado, alta, edición y baja | `userApiKey:*` |
| `/api/user-sessions` | Consulta y exportación | `usersession:view` |
| `/api/user-login-fails` | Consulta y exportación | `userloginfail:view` |

Ningún recurso de Identity admite `PATCH`.
