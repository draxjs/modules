# Pantallas y sesión

Identity trae sus pantallas hechas. Podés usarlas como están, reemplazar alguna o construir las tuyas sobre `useAuth`.

## Las rutas incluidas

`IdentityRoutes` las registra todas:

| Ruta | Pantalla | Acceso |
| --- | --- | --- |
| `/login`, `/registration` | Ingreso y registro | Público |
| `/password/recovery/request` | Pedir la recuperación | Público |
| `/password-policy` | Requisitos de la contraseña | Público |
| `/profile`, `/password/change` | Perfil y contraseña propia | Con sesión |
| `/crud/user`, `/crud/role`, `/crud/tenant`, `/crud/user-api-key` | Administración | `manage` de cada entidad |
| `/identity/user-session`, `/identity/user-login-fail` | Historial de accesos | `usersession:manage`, `userloginfail:manage` |

## Saber quién está conectado

```ts
const authStore = useAuthStore()
const nombre = computed(() => authStore.authUser?.name ?? '')
const tenant = computed(() => authStore.authUser?.tenant?.name ?? '-')
```

Usá siempre `computed`: el usuario cambia al iniciar sesión o cambiar de tenant, y es `null` sin sesión.

Para **decidir**, usá `useAuth`:

| Función | Qué hace |
| --- | --- |
| `isAuthenticated()` | Confirma que hay usuario y que su JWT está vigente |
| `hasPermission('x:y')` | Compara el permiso exacto |
| `login(usuario, clave, recordar?)` | Inicia sesión |
| `logout()` | Cierra la sesión y navega a `Login` |
| `switchTenant(id)` | Cambia de organización |
| `changeOwnPassword(actual, nueva)` | Cambia la contraseña propia |

## Reemplazar el login

Cambiá el componente de la ruta y conservá el resto:

```ts
const identityRoutes = IdentityRoutes.map(route =>
  route.name === 'IdentityLogin'
    ? {...route, name: 'Login', component: MiLogin}
    : route
)
```

El nombre tiene que ser `Login`, porque `logout()` navega ahí. No cambies los nombres `Profile` y `CrudUserApiKey`: el menú de usuario los usa.

Si solo querés otro diseño alrededor del formulario, reutilizá el componente `IdentityLogin` dentro de tu página:

```vue
<identity-login recovery register @login-success="router.push('/')" />
```

## Cambiar el CRUD de usuarios

Heredá el original y registralo después de instalar Pinia:

```ts
class CustomUserCrud extends UserCrud {
    get isExportable() { return false }
}
useIdentityCrudStore().setUserCrud(new CustomUserCrud())
```

Las opciones son las mismas de [cualquier CRUD](/modules/crud/pantalla). Con roles y tenants funciona igual.

## Un registro propio

1. Consultá `registrationOptions()`. Si `tenantRequired` es `true`, pedí también el nombre de la organización.
2. Enviá los datos con `register(form)`. No mandes rol ni tenant: los define el servidor.
3. Avisá que falta activar la cuenta por email. Registrarse no inicia sesión.
4. Si la respuesta trae `verificationEmailSent: false`, la cuenta existe igual. Ofrecé reenviar el correo con `resendVerificationEmail(email)`.

## Piezas para el layout

| Componente | Qué muestra |
| --- | --- |
| `IdentityProfileAvatar` | El avatar del usuario |
| `IdentityProfileDrawer` | Panel con perfil, API keys y cierre de sesión |
| `SwitchTenant` | Selector de organización, solo con `user:switchTenant` |
| `IdentityRememberMe` | La casilla de «recordarme», para un login propio |

## Para tener en cuenta

- Solo el cliente HTTP compartido renueva la sesión recordada. Si usás `fetch` o Axios, no ocurre.
- Los tokens se guardan en `localStorage`. Cuidá la aplicación contra XSS y no los escribas en logs.
