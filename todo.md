# Temas pendientes

## Módulo AI

- [ ] **Limitar lo que el cliente puede enviar a un agente.** Quien tiene `agent:session` puede elegir `model` y `toolMaxIterations` sin tope en `POST /api/ai/agent/message`, y agregar texto a las instrucciones con `memory` y `knowledgeBase`. Falta definir qué campos se aceptan y un máximo de iteraciones. Ver `packages/ai/ai-back/src/controllers/DraxAgentController.ts`.
- [ ] **Hacer portable `jsonSchema`.** OpenAI lo recibe sin convertir y exige `{type: 'json_schema', json_schema: {name, schema}}`; Google, Ollama y DeepSeek aceptan también un JSON Schema simple. Ver `packages/ai/ai-back/src/providers/ai/OpenAiProvider.ts`.
- [ ] **Enviar `inputFiles` al modelo.** Hoy solo se guarda en `AILog` y en la sesión; ningún proveedor manda su contenido. Al resolverlo, ajustar lo que `docs/agent-router.md` dice sobre los archivos adjuntos.
- [ ] **Liberar la memoria de las sesiones de agentes.** El historial y los dueños de cada conversación quedan en memoria hasta reiniciar, salvo que se borre la conversación. Ver `packages/ai/ai-back/src/agents/DraxAgent.ts`.
- [ ] **Registrar los embeddings en `AILog`.** `generateEmbedding` no deja registro de consumo.

## Módulo Email

- [ ] **Avisar cuando faltan credenciales SMTP.** Si falta `EMAIL_AUTH_USERNAME` o `EMAIL_AUTH_PASSWORD`, se conecta sin autenticarse y no avisa. Falta definir cómo distinguirlo de un servidor que no pide autenticación. Ver `prepareAuth` en `packages/email/email-back/src/services/EmailTransportService.ts`.
- [ ] **Rechazar un `EMAIL_SERVICE` desconocido.** Si Nodemailer no reconoce el nombre y no hay `EMAIL_HOST`, se conecta a `localhost` sin avisar.
- [ ] **Decidir qué hacer sin remitente.** Sin `from`, `EMAIL_FROM` ni usuario, el correo sale sin el encabezado `From` y muchos servidores lo rechazan. Lanzar un error afectaría a los servidores de desarrollo que hoy lo aceptan.
- [ ] **Respetar el límite de velocidad exacto.** Con `EMAIL_RATE_LIMIT` mayor que 1, las conexiones simultáneas pueden enviar hasta 4 correos de más en un período.
- [ ] **Hacer configurable el idioma del HTML.** La plantilla declara siempre `lang="es"`. Ver `packages/email/email-back/src/services/EmailLayoutService.ts`.
- [ ] **Probar OAuth2 con un proveedor real.** Los tests usan un servidor SMTP local; falta probar la renovación del token con Gmail o Microsoft.
- [ ] **Quitar `@drax/email-back` de `settings-back`.** Está en sus dependencias, pero su código no lo usa. Ver `packages/settings/settings-back/package.json`.

## Módulo LDAP

- [ ] **Decidir si una cuenta local vinculada puede entrar tras borrarse del directorio.** Conserva su contraseña local y el último rol que le dio LDAP, así que el respaldo local la sigue aceptando. Los tests actuales lo esperan. Ver `auth` en `packages/identity/identity-back/src/services/UserService.ts`.
- [ ] **Registrar los errores inesperados de `ldapLogin`.** La mutación responde `error.server` sin dejar rastro en el log, a diferencia de `auth`. Ver `packages/ldap/ldap-back/src/graphql/resolvers/ldap.resolvers.ts`.
- [ ] **Traducir `error.externalAuthUnavailable`.** No tiene texto en ningún idioma y el usuario ve la clave en pantalla. Ver `packages/identity/identity-back/src/errors/ExternalAuthUnavailableError.ts`.
- [ ] **Probar el bind con entradas ocultas en un directorio real.** El caso solo está cubierto con un cliente simulado; falta correr `testLdapIntegration`, que requiere Docker.
