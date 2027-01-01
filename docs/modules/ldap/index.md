# LDAP

LDAP permite que las personas entren a tu aplicación con su cuenta corporativa. Drax crea el usuario en el primer ingreso y le asigna un rol según sus grupos.

Es un complemento de [Identity](/modules/identity/): el formulario de login no cambia, y las sesiones y los permisos funcionan igual.

::: info Alcance
Funciona con OpenLDAP y directorios similares. No cubre Active Directory, grupos anidados, importación masiva ni cambio de contraseña en el directorio.
:::

## Qué pasa en un ingreso

<Flujo :pasos="[
  {titulo: 'Contraseña', texto: 'La valida el directorio'},
  {titulo: 'Datos', texto: 'Nombre, email y grupos'},
  {titulo: 'Rol y tenant', texto: 'Según los grupos'},
  {titulo: 'Usuario', texto: 'Se crea o actualiza'},
  {titulo: 'Sesión', texto: 'JWT normal de Drax'},
]" />

Drax nunca guarda la contraseña del directorio.

## Ponerlo en marcha

Necesitás Node 22 o posterior y los roles de destino ya creados.

**1.** Agregá `@drax/ldap-back` y llamá a `SetupLdap` después de cargar la configuración y conectar la base:

```ts
LoadCommonConfigFromEnv()
LoadIdentityConfigFromEnv()
// ...conexión a la base
await SetupLdap()
```

**2.** Configurá el directorio:

```dotenv
DRAX_LDAP_ENABLED=true
DRAX_LDAP_URL=ldaps://ldap.empresa.com:636
DRAX_LDAP_USERS_DN=ou=people,dc=empresa,dc=com
DRAX_LDAP_GROUPS_DN=ou=group,dc=empresa,dc=com
DRAX_LDAP_RDN_ATTRIBUTE=uid
DRAX_LDAP_ROLE_MAPPING={"sistemas":"Admin","ventas":"Operator"}
DRAX_LDAP_DEFAULT_ROLE=Operator
DRAX_LDAP_DEFAULT_TENANT=Empresa
```

**3.** Sumá `LdapI18nMessages`, de `@drax/ldap-front`, a los textos de la aplicación.

`DRAX_LDAP_RDN_ATTRIBUTE` indica cómo empieza el DN de tus usuarios: `cn` o `uid`. Los usuarios tienen que estar directamente en `DRAX_LDAP_USERS_DN`, no en ramas internas. Con LDAP activo, una configuración incorrecta impide arrancar el backend.

Usá `ldaps://`, o `ldap://` con `DRAX_LDAP_STARTTLS=true`. Sin cifrado, las contraseñas viajan a la vista. Si el certificado es de una autoridad propia, indicala en `NODE_EXTRA_CA_CERTS` antes de iniciar Node.

## Cómo se elige el rol

Gana la primera regla que se cumpla:

1. El primer par de `DRAX_LDAP_ROLE_MAPPING` cuyo grupo tenga el usuario. Ordenalos por prioridad.
2. El primer grupo que se llame **igual que un rol**.
3. `DRAX_LDAP_DEFAULT_ROLE`.

Si ninguna da un rol, el ingreso se rechaza. Cuidado con la segunda: un grupo llamado «Admin» entrega el rol Admin sin que lo hayas mapeado.

El tenant por defecto se asigna a quien no tenga uno, si la [política del rol](/guia/permisos-y-tenants#quien-tiene-tenant) lo permite. Si no existe, se crea.

## Cuentas locales

Siguen entrando por el mismo formulario. Su contraseña local vale si el directorio no las conoce o no responde.

Si una cuenta local tiene el mismo `username` que alguien del directorio, queda **vinculada**: toma su rol, nombre y email. Revisá esas coincidencias antes de activar LDAP, sobre todo en cuentas administradoras.

## Administrar usuarios

| Querés… | Hacelo en… |
| --- | --- |
| Cambiar el rol | Los grupos del directorio. Un cambio en Drax se pisa en el próximo ingreso |
| Cortar el acceso | Drax, desactivando al usuario. Si lo borrás, se vuelve a crear al entrar |
| Cambiar la contraseña | El directorio |

Dar de baja a alguien solo en el directorio no corta su sesión actual: las sesiones recordadas se renuevan sin consultarlo.

## Una pantalla de login separada

Es opcional. Registrá `LdapRoutes` en el backend y usá el componente `LdapLogin`:

```vue
<script setup lang="ts">
import {LdapLogin} from '@drax/ldap-vue'
import {useRouter} from 'vue-router'
const router = useRouter()
</script>

<template>
  <LdapLogin @login-success="router.push('/')" />
</template>
```

## Resolver problemas

Dos códigos llegan al usuario: **401** si algo de la cuenta no es válido y **503** si el directorio no responde o está mal configurado. La causa está solo en el log del backend.

Buscá las líneas con `[LDAP]` del mismo `reqId` y mirá `stage`:

| Etapa | Qué revisar |
| --- | --- |
| `configuration` | Una variable faltante o inválida. `issues` dice cuál |
| `StartTLS`, `lookup` | Red, puerto o certificado |
| `bind`, código 49 | La contraseña, `DRAX_LDAP_USERS_DN` o `DRAX_LDAP_RDN_ATTRIBUTE` |
| `user search`, `group search` | El usuario necesita permiso para leer su entrada y sus grupos |
| `role resolution` | Los grupos encontrados y el rol buscado |
| `profile validation` | Falta un email válido |
| `tenant resolution` | El tenant no existe, está inactivo o no se configuró |
| `synchronization` | El email ya lo usa otra cuenta |

Para ver también las etapas exitosas, activá `DRAX_LDAP_DEBUG=true` y apagalo al terminar: el log muestra bases DN, grupos y roles.

Para probar una cuenta desde código, sin crear usuario ni sesión:

```ts
const identity = await LdapServiceFactory().authenticate(username, password)
console.log(identity.subject, identity.email, identity.resolvedRole?.name)
```

## Importar usuarios de otro sistema

Guardá `authProvider: 'LDAP'` y el DN exacto en `authSubject`. Sin un vínculo válido, la cuenta queda bloqueada. No importes contraseñas, hashes ni sesiones.

## Probar contra un directorio real

El repositorio de Drax incluye pruebas con un OpenLDAP en Docker:

```bash
npm run testLdapIntegration --workspace @drax/ldap-back   # requiere Docker y OpenSSL
npm run test:ldap --workspace @drax/zuite-front           # navegador, con Playwright
```
