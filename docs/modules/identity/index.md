# Identity

Identity resuelve quién es el usuario y qué puede hacer: login, roles, permisos, organizaciones, API keys y las pantallas para administrar todo eso. Los demás módulos se apoyan en él.

Si buscás la idea general, empezá por [Permisos y tenants](/guia/permisos-y-tenants). Esta página cubre el módulo completo.

![Administración de usuarios, con rol y estado de cada uno](/img/usuarios.png)

## Qué incluye

- **Acceso**: login con usuario y contraseña, sesiones recordadas, registro público, verificación de email y recuperación de contraseña.
- **Autorización**: roles con permisos y separación de datos por organización.
- **Integraciones**: API keys para otros sistemas y login con proveedores externos.
- **Control**: política de contraseñas, historial de sesiones e intentos fallidos.
- **Pantallas**: login, perfil, usuarios, roles, tenants y API keys, listas para usar.

Para conectar un directorio corporativo está [LDAP](/modules/ldap/). Los correos de verificación y recuperación salen por [Email](/modules/email/).

## Las piezas

| Pieza | Qué es |
| --- | --- |
| **Usuario** | Una cuenta. Tiene un solo rol y, como máximo, un tenant |
| **Rol** | Una lista de permisos, más la regla sobre el tenant de quienes lo usan |
| **Tenant** | Una organización. Si se desactiva, sus usuarios no pueden entrar |
| **API key** | Una credencial para que otro sistema actúe como un usuario |
| **Sesión** | El registro de un ingreso, con IP y navegador |

Un rol también puede tener `childRoles`: los roles que sus usuarios pueden asignar y administrar. Por ejemplo, un supervisor que da de alta operadores, pero no administradores. No hereda sus permisos. Vacío significa sin límite.

## Cómo viaja la identidad

<Flujo :pasos="[
  {titulo: 'Login', texto: 'Devuelve un JWT'},
  {titulo: 'Request', texto: 'Lleva el JWT o una API key'},
  {titulo: 'Hooks', texto: 'Cargan request.rbac'},
  {titulo: 'Controller', texto: 'Comprueba el permiso'},
]" />

`request.rbac` existe siempre, también en los pedidos anónimos. Los hooks **identifican, pero no bloquean**: un endpoint que no comprueba nada es público.

## Proteger un endpoint

```ts
async approve(request, reply) {
    try {
        request.rbac.assertPermission('invoice:approve')
        const {userId, tenantId} = request.rbac
        return await this.service.approve(request.params.id, userId, tenantId)
    } catch (e) {
        return this.replyError(e, reply)
    }
}
```

`assertPermission` responde 401 si no hay identidad y 403 si falta el permiso. También podés usar `assertAuthenticated()`, `assertOrPermissions([...])` y `hasPermission()`.

## Proteger una pantalla

Declará lo que pide la ruta. El guard del router, ya incluido en el scaffold, hace el resto:

```ts
{path: '/facturas', component: InvoicesPage, meta: {auth: true, permission: 'invoice:manage'}}
```

## Crear roles y usuarios del sistema

Se ejecutan en el arranque, después de cargar los permisos. Podés repetirlos sin duplicar datos.

```ts
await CreateOrUpdateRole({
    name: 'Supervisor',
    permissions: [UserPermissions.View, UserPermissions.Manage],
    childRoles: ['Operator'], // creá antes los roles hijos
    tenantPolicy: TenantPolicy.Required,
    readonly: true,
})

await CreateUserIfNotExist({
    username: 'ana', name: 'Ana Pérez', email: 'ana@example.com',
    password: process.env.ANA_PASSWORD, role: 'Supervisor', active: true,
})
```

Sin `active: true`, el usuario no puede entrar. Con MongoDB, el `username` admite solo letras y números: un email no sirve.

## Registro público

Está disponible en `/registration`. Crea cuentas **inactivas**, que se activan con un enlace por email. Necesita:

- `DRAX_DEFAULT_ROLE`: el nombre exacto de un rol que exista.
- [Email](/modules/email/) configurado, para el enlace.
- `DRAX_REGISTRATION_TENANT_ENABLED=true`, si cada registro debe crear su propia organización.

## Sesiones y «recordarme»

El JWT dura una hora por defecto. Con «recordarme», la sesión se renueva sola hasta 30 días sin alargar la vida del JWT. Hay que activarlo de los dos lados:

```bash
DRAX_REMEMBER_ME_ENABLED=true        # back
VITE_DRAX_REMEMBER_ME_ENABLED=true   # front, al compilar
```

::: warning Un JWT emitido vale hasta que vence
Cerrar sesión, desactivar al usuario, cambiar su contraseña o borrar la sesión del historial no lo invalidan. Si necesitás cortes rápidos, bajá `DRAX_JWT_EXPIRATION`.
:::

## Política de contraseñas

Definila en el arranque con `SetProjectPasswordPolicy`, o por entorno con las variables `PASSWORD_POLICY_*`, que tienen prioridad. Cubre largo, tipos de caracteres y reutilización de contraseñas anteriores.

El vencimiento (`PASSWORD_POLICY_EXPIRATION_DAYS`) es solo informativo: no bloquea el ingreso.

## API keys

Cada usuario puede crear las suyas, con sus mismos permisos y una lista opcional de IP permitidas. Se envían en el header `x-api-key`.

El secreto se muestra **una sola vez**, al crearla. Detrás de un proxy, configurá `trustProxy` en Fastify para que el control de IP vea la dirección real.

## Recuperar el acceso

Si se perdió la contraseña del administrador, el scaffold incluye un script que usa `RecoveryUserPassword`:

```bash
cd back
npm run recoveryAdmin
```

## Para tener en cuenta

- Los cambios de rol y de API keys tardan hasta 10 segundos en aplicarse, por la cache.
- Una sesión con tenant administra solo los usuarios de ese tenant.
- El enlace de recuperación usa `DRAX_BASE_URL`, así que el frontend debe responder en esa URL.
- GraphQL no incluye registro, verificación, recuperación ni «recordarme».

## Para seguir

- [Pantallas y sesión](./pantallas): reemplazar el login, leer el usuario actual.
- [Login externo](./login-externo): Google u otro proveedor.
- [API REST](./api): endpoints y permisos.
