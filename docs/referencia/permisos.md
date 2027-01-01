# Permisos

Los permisos que trae cada módulo. Cómo funcionan está en [Permisos y tenants](/guia/permisos-y-tenants).

Una regla vale para todos: **`manage` abre la pantalla y no incluye a los demás**. Quien usa un listado necesita también `view`.

## Tus entidades

Arch genera `view`, `create`, `update`, `delete` y `manage`, con el nombre de la entidad en minúsculas: `ProductItem` produce `productitem:view`.

Si la entidad tiene dueño por usuario, podés agregar a mano `viewAll`, `updateAll`, `deleteAll` o `all`, que equivale a los tres.

## Identity

| Permiso | Qué habilita |
| --- | --- |
| `user:view`, `user:create`, `user:update`, `user:delete`, `user:manage` | Usuarios |
| `user:changePassword` | Cambiar la contraseña de otro usuario |
| `user:switchTenant` | Cambiar de tenant y ver todos los activos |
| `role:view`, `role:create`, `role:update`, `role:delete`, `role:manage` | Roles |
| `role:permissions` | Leer el catálogo. Hace falta para editar roles en la pantalla |
| `tenant:view`, `tenant:create`, `tenant:update`, `tenant:delete`, `tenant:manage` | Tenants |
| `userApiKey:view`, `userApiKey:create`, `userApiKey:update`, `userApiKey:delete`, `userApiKey:manage` | API keys propias |
| `userApiKey:viewAll` | API keys de todos |
| `usersession:view`, `usersession:viewAll`, `usersession:manage` | Historial de sesiones, propio o de todos |
| `userloginfail:view`, `userloginfail:viewAll`, `userloginfail:manage` | Intentos fallidos, propios o de todos |

## Crud

| Permiso | Qué habilita |
| --- | --- |
| `crudSavedQuery:view`, `crudSavedQuery:create`, `crudSavedQuery:delete` | Consultas guardadas |

## Media

| Permiso | Qué habilita |
| --- | --- |
| `file:upload` | Subir archivos. Lo necesita quien use un formulario con adjuntos |
| `file:view`, `file:create`, `file:update`, `file:delete`, `file:manage` | Archivos propios |
| `file:viewAll`, `file:updateAll`, `file:deleteAll` | Archivos de otros, dentro del tenant |

## Dynamic

| Permiso | Qué habilita |
| --- | --- |
| `dynamicentity:view`, `dynamicentity:create`, `dynamicentity:update`, `dynamicentity:delete`, `dynamicentity:manage` | Configurar entidades. Publicar y archivar usan `update` |
| `dynamicentity:createGlobal` | Crear entidades compartidas entre tenants |
| `dynamicentityrecord:view`, `dynamicentityrecord:create`, `dynamicentityrecord:update`, `dynamicentityrecord:delete` | Registros de **todas** las entidades dinámicas |
| `dynamicentityrecord:deleteAll` | Borrar todos los registros de una entidad |

## Dashboard

| Permiso | Qué habilita |
| --- | --- |
| `dashboard:view`, `dashboard:create`, `dashboard:update`, `dashboard:delete`, `dashboard:manage` | Tableros guardados |

Cada tarjeta pide además el `view` de su entidad.

## Settings

| Permiso | Qué habilita |
| --- | --- |
| `setting:manage` | La pantalla de ajustes |
| `setting:update` | Cambiar cualquier ajuste |
| `setting:sensitive` | Ver contraseñas y secretos |
| `setting:view` | Está declarado, pero ningún endpoint lo comprueba |

## Audit

| Permiso | Qué habilita |
| --- | --- |
| `audit:view`, `audit:manage` | Consultar auditorías y abrir sus pantallas |

## Recovery

| Permiso | Qué habilita |
| --- | --- |
| `recovery:manage` | La pantalla |
| `recovery:dump`, `recovery:restore` | Copiar y reemplazar la base |
| `recovery:fileBackup`, `recovery:fileRestore` | Copiar y reemplazar los archivos |

## AI

| Permiso | Qué habilita |
| --- | --- |
| `agent:session` | Conversar con agentes |
| `ai:prompt` | Enviar prompts libres y generar imágenes. Solo para roles de confianza |
| `ai:promptCrud` | El asistente de formularios |
| `agentsession:view`, `agentsession:delete` | Ver y borrar las conversaciones propias |
| `agentsession:create`, `agentsession:update`, `agentsession:manage` | El resto del CRUD y su pantalla |
| `ailog:view`, `ailog:manage` | Ver el consumo del tenant, con el texto de cada prompt |
| `tts:textToSpeech` | Generar audio con ElevenLabs |
| `ttsvoice:view` | Elegir voces en el chat |
| `ttsvoice:create`, `ttsvoice:update`, `ttsvoice:delete`, `ttsvoice:manage` | Administrar voces |
