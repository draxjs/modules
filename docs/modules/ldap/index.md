# Módulo LDAP

LDAP es un módulo opcional de Drax que integra la autenticación de directorio con Identity. Identity emite los tokens, administra las sesiones y aplica los roles de la aplicación.

| Paquete | Responsabilidad |
| --- | --- |
| `@drax/ldap-share` | Tipos de entrada, resultado e identidad del directorio. |
| `@drax/ldap-back` | Configuración, autenticación, rutas REST y resolvers GraphQL. |
| `@drax/ldap-front` | Providers REST y GraphQL y mensajes traducidos. |
| `@drax/ldap-vue` | Componente `LdapLogin` para la pantalla dedicada. |

La implementación cubre el esquema usado por Dracul: DN `cn=<usuario>,<base de usuarios>`, atributos `cn`, `mail` y `gidNumber`, y búsqueda de los grupos del usuario bajo la base de grupos, por `member`, `uniqueMember`, `memberUid` o `gidNumber`. No implementa Active Directory ni grupos anidados. El usuario autenticado debe poder leer su identidad y los nombres de sus grupos; no se solicita `userPassword`.

Requiere Node.js 22 o posterior y `ldapts` 9.2.0. LDAP está deshabilitado por defecto.

## Instalación

Agregá `@drax/ldap-back` al backend y llamá a `await SetupLdap()` después de configurar Identity y conectar la base de datos. El login existente de Identity delega al módulo cuando LDAP está habilitado. Las cuentas locales siguen entrando desde el mismo formulario.

- **REST**. Registrá `LdapRoutes` para habilitar `POST /api/ldap/login`.
- **GraphQL**. Combiná `ldapTypeDefs` y `ldapResolvers` con el esquema y los resolvers de Identity para habilitar `ldapLogin(input: AuthInput!)`.
- **Frontend**. Incorporá `LdapI18nMessages` al i18n de la app. Las aplicaciones pueden usar `IdentityLogin` para el formulario compartido o `LdapLogin` para una entrada dedicada al directorio.

Zuite ya incorpora la integración. El acceso a recursos sigue las reglas RBAC de Identity.

## Configuración

Definí estas variables del lado del backend.

```dotenv
DRAX_LDAP_ENABLED=true
DRAX_LDAP_DEBUG=false
DRAX_LDAP_URL=ldaps://ldap.example.test:636
DRAX_LDAP_USERS_DN=ou=people,dc=example,dc=test
DRAX_LDAP_RDN_ATTRIBUTE=cn
DRAX_LDAP_GROUPS_DN=ou=group,dc=example,dc=test
DRAX_LDAP_STARTTLS=false
DRAX_LDAP_ROLE_MAPPING={"sistemas":"Admin","ventas":"Operator"}
DRAX_LDAP_DEFAULT_ROLE=Desarrollo
DRAX_LDAP_DEFAULT_TENANT=Empresa
```

En cada ingreso, Drax elige el rol en este orden:

1. El primer par de `DRAX_LDAP_ROLE_MAPPING` cuyo grupo tenga el usuario. Es un objeto JSON `{"grupo":"Rol"}`, en orden de prioridad.
2. El primer grupo, en el orden del directorio, que se llame igual que un rol.
3. El rol de `DRAX_LDAP_DEFAULT_ROLE`.

Los nombres se comparan sin distinguir mayúsculas ni espacios en los extremos. Se rechaza el ingreso si el rol elegido no existe, si ninguna regla da un rol o si algún grupo del usuario carece de un único nombre legible. Si no usás el mapeo, quitá la variable: un valor vacío o con grupos repetidos impide arrancar el backend.

`DRAX_LDAP_DEFAULT_TENANT` es el nombre del tenant para usuarios que no tienen uno; si no existe, se crea. Se aplica cuando la política del rol es opcional u obligatoria. Con política prohibida, el usuario queda sin tenant. Si es obligatoria y no hay tenant, se rechaza el ingreso.

Con LDAP habilitado, las bases DN y una URL válida son obligatorias. Una aplicación también puede establecer las claves del enum `LdapConfig` mediante `DraxConfig`, como el resto de la configuración del framework.

`DRAX_LDAP_RDN_ATTRIBUTE` define el atributo del DN de acceso y del username. Por defecto usa `cn`. Para entradas como `uid=jperez,ou=people,dc=example,dc=test`, usá `uid`. El nombre visible se obtiene de `displayName`; si falta, de `cn` y, por último, del username. Cambiar esta variable no migra el DN de cuentas ya vinculadas.

Para StartTLS usar `DRAX_LDAP_URL=ldap://...` y `DRAX_LDAP_STARTTLS=true`. Para LDAPS usar `ldaps://...` y StartTLS deshabilitado. `ldap://` sin StartTLS conserva el transporte legacy solo si se configura explícitamente; transmite credenciales sin cifrado.

Usar `NODE_EXTRA_CA_CERTS` al arrancar Node cuando se necesita confiar en una CA corporativa. La verificación del certificado se mantiene habilitada tanto en LDAPS como en StartTLS, incluso si otro componente utiliza el opt-out global de TLS. No hay una opción LDAP para omitirla. Cada conexión tiene timeout de conexión de 1500 ms y timeout por operación de 5000 ms; búsquedas limitadas y conexión cerrada al finalizar.

## Diagnóstico del login

El backend registra los errores de autenticación LDAP con `[LDAP]` incluso con `DRAX_LDAP_DEBUG=false`. En un rechazo del directorio, revisá la etapa, el servidor, el DN con el usuario oculto, el código y el diagnóstico filtrado. El código 49 durante el bind indica que LDAP rechazó las credenciales. Sin más detalle del servidor, no permite distinguir un DN incorrecto de una contraseña inválida.

Para ver también las etapas exitosas, activá temporalmente `DRAX_LDAP_DEBUG=true` y reiniciá el backend. Buscá las líneas del mismo `reqId`. Si aparece `Local fallback rejected`, revisá el motivo y el estado de la cuenta local. Si aparece `Bind succeeded`, el directorio aceptó las credenciales. Revisá las líneas siguientes para identificar problemas de lectura, grupo, rol o alta. El registro incluye las bases DN y los nombres de grupos y roles. Desactivá la opción al terminar.

## Identidad y permisos

El primer login válido crea un usuario con `authProvider: 'LDAP'`, `authSubject` con el DN canónico, sin password local y con el rol asignado. Mongo y SQLite persisten el mismo vínculo. Se usa el username canónico del directorio, incluyendo cuando el usuario ingresó otra combinación de mayúsculas. DN y filtros se construyen con el escape de `ldapts`.

Cada ingreso actualiza nombre, email y rol con los datos del directorio, y el tenant según la política del rol. Se conservan el ID, el estado activo, el teléfono y el avatar. Para cambiar el rol, modificá los grupos o el mapeo: un cambio hecho en Drax se reemplaza en el siguiente ingreso. Si el directorio deja de publicar `mail`, se conserva el email anterior; las altas nuevas requieren uno válido. Las ediciones de usuario no pueden alterar el proveedor o el identificador externo, cambiar password ni renombrar una cuenta LDAP. Tampoco puede autenticarse por email como alternativa al bind LDAP.

Las cuentas locales entran con su contraseña local si el directorio no encuentra al usuario y rechaza el bind, o si no responde. Como un directorio puede ocultar entradas a los anónimos, Drax siempre intenta el bind antes de usar la contraseña local; por eso el directorio también recibe las credenciales de las cuentas locales.

Si una cuenta local tiene el mismo username que un usuario del directorio, se vincula en el primer ingreso LDAP válido: toma su rol, nombre y email, y conserva su contraseña local. Nunca se vincula una cuenta por coincidencia de email. La provisión se realiza desde el login, no desde el CRUD genérico de usuarios.

Las cuentas LDAP no pueden cambiar ni recuperar una contraseña local, ni usar un hash local importado como fallback. Deshabilitar LDAP impide nuevos logins y refresh de estas cuentas. Desactivar un usuario en Drax impide nuevos logins y refresh aunque el bind sea correcto.

Los refresh tokens LDAP se vinculan al DN y mantienen la rotación y vencimiento absoluto existentes. No consultan el directorio en cada refresh. Un cambio o baja exclusivamente en LDAP no revoca inmediatamente un JWT o refresh ya emitido; para cortar nuevas renovaciones se desactiva la cuenta en Drax. Un JWT vigente conserva la política habitual del framework hasta su vencimiento.

## Migración de cuentas LDAP

En instalaciones del preview que guardaban `ldapDn`, `SetupLdap()` migra el vínculo en MongoDB y SQLite. Conserva ID, rol y estado. Si se importan usuarios de Dracul, traducir `fromLDAP: true` a `authProvider: 'LDAP'` y guardar el DN canónico validado en `authSubject`. Una cuenta externa queda bloqueada hasta tener un vínculo válido.

No importar contraseñas, `userPassword`, hashes ni sesiones legacy para las cuentas LDAP. Las cuentas locales conservan su esquema y validación de password. No es necesario compartir la base de Dracul con Drax.

## Contrato de errores

El formulario compartido usa `POST /api/auth/login` o la mutación `auth`. El login dedicado usa `POST /api/ldap/login` o la mutación `ldapLogin`. REST admite `{username,password,rememberMe?}` y GraphQL admite `{username,password}` y devuelve `accessToken`. Credenciales inválidas, cuenta desactivada, identidad distinta, alta sin un rol válido y colisiones devuelven el `BadCredentialsError` neutral existente, HTTP 401. El controlador produce una única respuesta.

Indisponibilidad de LDAP, fallo de TLS o configuración no utilizable devuelven HTTP 503 con `LdapUnavailableError` y mensaje `error.ldapUnavailable`. El error no contiene mensajes, atributos ni credenciales del proveedor. En GraphQL, la mutación dedicada devuelve `error.ldapUnavailable` para fallos LDAP. La mutación `auth` devuelve los mismos mensajes.

## Pruebas y build

Desde la raíz del monorepo, con sus dependencias inicializadas:

```sh
npm run prepublish --workspace @drax/ldap-share
npm run prepublish --workspace @drax/ldap-back
npm test --workspace @drax/ldap-back
npm run testLdapIntegration --workspace @drax/ldap-back
```

Las pruebas rápidas usan Vitest, como los tests recientes de Identity; prueban el transporte mediante un mock de `ldapts` y las rutas con servicios Drax y SQLite reales. Los scripts existentes con Node Test Runner no ejecutan estos tests Vitest.

La integración requiere Docker y OpenSSL. Levanta un OpenLDAP aislado, fijado por digest, en puertos aleatorios publicados solo en loopback. Usa LDIF sintético, habilita lectura de grupos para usuarios autenticados y genera su CA/certificados temporales para evitar los certificados vencidos incluidos en la imagen de fixture. No cambia el LDAP corporativo ni el estado del Swarm.

El runner verifica HTTP, persistencia real de SQLite y MongoDB, provisión, JWT/refresh, DN con caracteres escapados, permisos y fallos, y ambos transportes TLS. Mongo usa `mongodb-memory-server`. Una comprobación adicional ejecuta el transporte compilado contra un certificado no confiable. Las credenciales y claves TLS de la fixture son temporales y se eliminan al finalizar; no son valores de producción.

La suite real es separada de los tests rápidos y falla si Docker, OpenSSL o la fixture no están disponibles. No reemplaza la prueba de conectividad, certificados y esquema del directorio corporativo antes de usar LDAP en una aplicación real.

## Pruebas de navegador con Zuite

Con el monorepo inicializado con `npm run setup` y Docker en ejecución, instalá Chromium para Playwright y ejecutá la suite desde la raíz.

```sh
npm exec --workspace @drax/zuite-front -- playwright install chromium
npm run test:ldap --workspace @drax/zuite-front
```

La suite compila Zuite, levanta MongoDB y OpenLDAP aislados y usa las cuentas sintéticas de la integración LDAP. Comprueba el formulario compartido, el rol por grupo y el rol por defecto, «Recordarme», el login dedicado por REST y GraphQL y el comportamiento cuando LDAP está caído. El formulario dedicado se monta en una página que solo se compila para estas pruebas.
