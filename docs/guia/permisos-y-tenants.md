# Permisos y tenants

Drax responde dos preguntas distintas en cada pedido. Los **permisos** dicen qué acciones puede hacer un usuario. El **tenant** dice sobre qué datos.

## Permisos

Un permiso es un texto con la forma `entidad:acción`, como `product:create`. Los permisos se agrupan en un **rol** y cada usuario tiene un solo rol.

Toda entidad generada trae cinco:

| Permiso | Qué habilita |
| --- | --- |
| `product:view` | Leer, buscar, agrupar y exportar por la API |
| `product:create` | Crear e importar |
| `product:update` | Editar |
| `product:delete` | Eliminar |
| `product:manage` | Abrir la pantalla |

::: warning `manage` no incluye a los demás
Solo abre la pantalla. Un rol que usa el listado necesita `product:manage` **y** `product:view`. La regla vale para todos los módulos de Drax.
:::

Los roles se crean desde la pantalla o, si son parte del sistema, desde código:

```ts
await CreateOrUpdateRole({
    name: 'Vendedor', // debe empezar con mayúscula
    permissions: ['product:manage', 'product:view', 'brand:view'],
    childRoles: [],
    readonly: true, // no se edita desde la pantalla
})
```

![Formulario de un rol, con los permisos agrupados por entidad](/img/roles.png)

### Comprobar un permiso

Los controllers generados ya comprueban los suyos. En un endpoint propio, hacelo vos:

```ts
request.rbac.assertPermission('product:approve')
```

En una pantalla, `hasPermission` sirve para mostrar u ocultar:

```vue
<script setup lang="ts">
import {useAuth} from '@drax/identity-vue'
const {hasPermission} = useAuth()
</script>

<template>
  <v-btn v-if="hasPermission('product:approve')">Aprobar</v-btn>
</template>
```

Ocultar un botón no protege nada: **el backend tiene que comprobarlo igual**. Y un endpoint sin comprobación es público, aunque el resto de la aplicación pida login.

## Tenants

Un **tenant** es una organización que comparte la aplicación con otras sin ver sus datos: una empresa cliente, una sucursal. Si tu aplicación es para una sola organización, podés ignorarlos.

Para separar los datos de una entidad, agregale un campo `tenant`:

```ts
tenant: {type: 'ref', ref: 'Tenant', refDisplay: 'name', unique: false, index: true}
```

Arch reconoce ese nombre y activa el aislamiento completo en el controller:

- Los listados muestran solo los registros del tenant de la sesión.
- Al crear, el tenant se asigna solo y después no se puede cambiar.
- Leer, editar o borrar un registro de otro tenant se rechaza.

Una sesión **sin** tenant ve los datos de todos. Es el caso típico de un superadministrador.

### Quién tiene tenant

Lo decide la política del rol, `tenantPolicy`:

| Valor | Efecto |
| --- | --- |
| `required` | Todo usuario con ese rol pertenece a un tenant |
| `optional` | Puede tenerlo o no. Es el valor por defecto |
| `forbidden` | Nunca tiene tenant |

Quien tenga el permiso `user:switchTenant` puede pasar de un tenant a otro sin cerrar sesión.

## Datos de cada usuario

Lo mismo existe por usuario. Con un campo `user` o `createdBy`, cada persona ve y modifica solo lo que creó.

Para que un supervisor vea todo, agregá a mano los permisos que Arch no genera:

```ts
enum TaskPermissions {
    // ...los generados
    ViewAll = 'task:viewAll',
    UpdateAll = 'task:updateAll',
    DeleteAll = 'task:deleteAll',
}
```

Estos permisos saltean la regla por usuario, nunca la de tenant.

## Cómo se combinan

| Pregunta | Quién la responde |
| --- | --- |
| ¿Puede hacer esta acción? | Los permisos del rol |
| ¿Es de su organización? | El tenant de la sesión |
| ¿Es suyo? | El campo `user` o `createdBy`, salvo con un permiso `*All` |

Para usuarios, sesiones, API keys y login externo, seguí en [Identity](/modules/identity/).
