# Login externo

Hay dos formas de conectar otra fuente de usuarios. La diferencia está en **quién recibe la contraseña**.

| Caso | Camino |
| --- | --- |
| El usuario escribe su contraseña en tu app y otro sistema la valida | Un proveedor externo |
| El usuario entra en la web de Google, Microsoft u otro y vuelve con una credencial | Una ruta propia |

Para un directorio LDAP no hace falta escribir nada: usá el módulo [LDAP](/modules/ldap/).

## Validar contra otro sistema

Implementá `IExternalAuthProvider` y registralo al arrancar. El formulario de login no cambia.

```ts
registerExternalAuthProvider({
    name: 'ERP',
    enabled: () => true,
    async authenticate(username, password, logger) {
        const persona = await erp.login(username, password)
        if (!persona) throw new BadCredentialsError()
        return {
            subject: persona.id, // identificador estable en el otro sistema
            username: persona.usuario,
            name: persona.nombre,
            email: persona.email,
            initialRoleName: 'Operator',
        }
    },
})
```

En el primer ingreso se crea el usuario. En los siguientes se actualizan sus datos.

El error que lances decide qué pasa:

| Error | Resultado |
| --- | --- |
| `BadCredentialsError` | Se rechaza el ingreso |
| `ExternalAuthUnavailableError` | Se informa que el proveedor no responde |
| `ExternalAuthFallbackError` | Se prueba la contraseña local, solo en cuentas locales |

Se admite **un solo** proveedor registrado.

## Entrar con Google u otro proveedor web

<Flujo :pasos="[
  {titulo: 'Proveedor', texto: 'Entrega una credencial al navegador'},
  {titulo: 'Tu ruta', texto: 'La verifica con el SDK'},
  {titulo: 'authByEmail', texto: 'Busca o crea el usuario'},
  {titulo: 'JWT', texto: 'Sesión normal de Drax'},
]" />

El scaffold incluye esta integración para Google en `back/src/modules/google/` y `front/src/modules/google/`. Sirve de modelo para otros proveedores.

En el backend, verificá la credencial y recién después iniciá la sesión:

```ts
const {email, name} = await verificarCredencial(request.body.credential) // SDK del proveedor

return await UserServiceFactory().authByEmail(
    email,
    true, // crear la cuenta si no existe
    userData, // rol y tenant definidos por el servidor
    {userAgent: request.headers['user-agent'], ip: request.ip},
    request.body.rememberMe,
)
```

::: danger Verificá antes de llamar a `authByEmail`
Inicia sesión **sin contraseña**. Con un email que llega sin verificar, cualquiera entra como cualquiera.
:::

Registrá la ruta con `config: {identityJwt: 'ignore'}`, para que un token vencido no impida volver a entrar.

En el frontend, hacé el intercambio dentro de `loginWithSession`:

```ts
const {loginWithSession} = useAuth()

await loginWithSession(async (remember) =>
    await HttpRestClientFactory.getInstance().post('/api/google/login',
        {credential, rememberMe: remember},
        {removeHeaders: ['Authorization']}) as ILoginResponse,
rememberMe.value)
```

Si la ruta crea cuentas y usás MongoDB, generá un `username` de letras y números: un email no es válido.
