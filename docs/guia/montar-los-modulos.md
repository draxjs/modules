# Montar los módulos

El scaffold ya conecta Crud, Identity, Media, Settings, Dashboard, Audit, AI y Recovery. Esta página sirve para sumar uno que falta, como [Dynamic](/modules/dynamic/) o [LDAP](/modules/ldap/), o para entender lo que ya está hecho.

Casi todos los módulos se montan igual: **rutas y permisos en el backend; rutas, textos y menú en el frontend**.

## En el backend

**1. Permisos.** Sumalos al catálogo, así se pueden asignar a los roles:

```ts
LoadPermissions([
    ...Object.values(UserPermissions),
    ...Object.values(SettingPermissions),
    ...Object.values(AuditPermissions),
    // ...
])
```

**2. Rutas.** Registralas después de los tres hooks de Identity, que son los que identifican al usuario:

```ts
fastify.decorateRequest('authUser', null)
fastify.addHook('onRequest', jwtMiddleware)
fastify.addHook('onRequest', apiKeyMiddleware)
fastify.addHook('onRequest', rbacMiddleware) // siempre al final

fastify.register(UserRoutes)
fastify.register(SettingRoutes)
fastify.register(AuditRoutes)
```

**3. Plugins de Fastify.** Los archivos necesitan `@fastify/multipart` para recibirlos y `@fastify/static` para enviarlos.

## En el frontend

**1. Rutas.** Cada módulo exporta las suyas, con el permiso que pide cada pantalla:

```ts
const routes = [...IdentityRoutes, ...SettingRoutes, ...AuditRoutes]
```

**2. Textos.** Combinalos con `deepmerge`. Los últimos tienen prioridad, así que dejá los tuyos al final:

```ts
const messages = merge.all([CommonI18nMessages, CrudI18nMessages, IdentityI18nMessages, misTextos])
```

**3. Entidades.** Registrá cada CRUD. Los tableros, los filtros dinámicos y las referencias lo buscan ahí por su nombre:

```ts
useEntityStore().addEntity(ProductCrud.instance)
```

**4. Menú.** Agregá un ítem con el nombre de la ruta y su permiso.

El orden al iniciar la aplicación también cuenta: primero Pinia, después la sesión y por último el router.

```ts
app.use(pinia)
await setupAuthSession()
app.use(vuetify).use(router).use(i18n)
app.mount('#app')
```

## Qué agrega cada módulo

| Módulo | Rutas del backend | Permisos | Frontend |
| --- | --- | --- | --- |
| [Identity](/modules/identity/) | `UserRoutes`, `RoleRoutes`, `TenantRoutes`, `UserApiKeyRoutes`, `UserSessionRoutes`, `UserLoginFailRoutes` | Un enum por entidad, como `UserPermissions` | `IdentityRoutes`, `IdentityI18nMessages` |
| [Crud](/modules/crud/) | `CrudSavedQueryFastifyRoutes` (opcional) | `CrudSavedQueryPermissions` | `CrudI18nMessages` |
| [Media](/modules/media/) | `MediaRoutes`, `FileRoutes` | `MediaPermissions`, `FilePermissions` | `MediaRoutes`, `MediaI18nMessages` |
| [Settings](/modules/settings/) | `SettingRoutes` | `SettingPermissions` | `SettingRoutes`, `SettingI18nMessages` |
| [Dashboard](/modules/dashboard/) | `DashboardRoutes` | `DashboardPermissions` | `DashboardCrudRoute`, `DashboardI18nMessages` |
| [Audit](/modules/audit/) | `AuditRoutes` y el listener de eventos | `AuditPermissions` | `AuditRoutes`, `AuditI18nMessages` |
| [Dynamic](/modules/dynamic/) | `DynamicEntityRoutes`, `DynamicEntityRecordRoutes` | `DynamicEntityPermissions`, `DynamicEntityRecordPermissions` | `DynamicEntityCrudRoute`, `DynamicEntityI18n` |
| [Recovery](/modules/recovery/) | `RecoveryFastifyRoutes` | `RecoveryPermissions` | `RecoveryRoutes`, `RecoveryI18nMessages` |
| [AI](/modules/ai/) | `AIRoutes`, `DraxAgentRoutes`, `AgentSessionRoutes`, `AILogRoutes`, `TTSRoutes`, `TTSVoiceRoutes` | Un enum por función, como `AgentPermissions` | `AiRoutes`, `AiI18nMessages` |
| [LDAP](/modules/ldap/) | `SetupLdap` en el arranque; `LdapRoutes` es opcional | Usa los de Identity | `LdapI18nMessages` |
| [Email](/modules/email/) | Ninguna: se usa desde código | No tiene | No tiene |

::: tip Después de sumar permisos
Asignalos a los roles que correspondan y volvé a iniciar sesión. Los cambios de un rol tardan hasta 10 segundos en aplicarse, por la cache.
:::

## Variables de entorno

Cargá el `.env` **antes** de importar los packages de Drax: algunos leen su configuración al importarse. La lista completa está en [Variables de entorno](/referencia/variables-de-entorno).
