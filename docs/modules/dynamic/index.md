# Dynamic

Dynamic permite que un administrador diseñe una entidad desde la web. Al publicarla obtiene su pantalla y su API, sin generar código ni volver a desplegar.

![Listado de una entidad dinámica, igual al de cualquier otra](/img/dinamicas-registros.png)

## ¿Dynamic o una entidad con código?

| Elegí Dynamic si… | Elegí [Arch](/modules/arch/) si… |
| --- | --- |
| Los campos los decide el usuario | Los campos los decidís vos |
| Cambian seguido o varían por cliente | Son estables |
| Alcanza con cargar y consultar datos | Hay reglas de negocio |
| | Se relaciona con otras entidades o lleva archivos |

Una entidad dinámica no admite relaciones, archivos, contraseñas, lógica propia ni permisos por entidad. Funciona solo con MongoDB y REST.

## De la idea a la API

<Flujo :pasos="[
  {titulo: 'Borrador', texto: 'Se edita libremente'},
  {titulo: 'Publicada', texto: 'Tiene pantalla y API'},
  {titulo: 'Archivada', texto: 'No responde, conserva los datos'},
]" />

Una entidad archivada se puede volver a publicar. Solo los borradores se eliminan.

El configurador está en `/crud/dynamic-entity`. Cada campo define su tipo, sus límites y cómo participa: si es columna, si se busca, se filtra, se ordena o se agrupa.

![Configurador de una entidad dinámica](/img/dinamicas-editor.png)

Las entidades publicadas aparecen en `/dynamic-entities`. Cada una muestra en pantalla la documentación de su propia API.

## Cambiar una entidad publicada

Los datos ya cargados limitan lo que se puede modificar:

| Cambio | ¿Se puede? |
| --- | --- |
| Etiquetas, orden, columnas, campos opcionales nuevos | Sí, directamente |
| Sumar opciones, ampliar límites, cambiar el valor por defecto | Archivando, editando y publicando de nuevo |
| Quitar o renombrar un campo, cambiar su tipo, volverlo obligatorio | No. Creá otra entidad y migrá los datos |

Mientras está archivada, su pantalla y su API no responden.

## Tenants

- Una entidad **con** tenant existe solo para esa organización.
- Una entidad **sin** tenant es compartida: todos usan la misma definición, pero cada uno ve únicamente sus registros.

Una sesión sin tenant ve las entidades compartidas y solo los registros sin tenant. No ve los de las organizaciones.

## Permisos

Configurar y usar son cosas separadas:

- `dynamicentity:*` para el configurador. Necesita `manage` y `view`, y además `createGlobal` para crear entidades compartidas.
- `dynamicentityrecord:*` para los registros. Vale para **todas** las entidades disponibles; no se puede dar acceso a una sola.

## Ponerlo en marcha

```ts
LoadPermissions([
    ...Object.values(DynamicEntityPermissions),
    ...new Set(Object.values(DynamicEntityRecordPermissions)),
])

fastify.register(DynamicEntityRoutes)
fastify.register(DynamicEntityRecordRoutes)
```

En el frontend, sumá `DynamicEntityCrudRoute` al router y `DynamicEntityI18n` a los textos, los dos de `@drax/dynamic-vue`. Importar archivos requiere `@fastify/multipart`.

## Usar los registros desde tu código

En el navegador:

```ts
const orders = new DynamicEntityRecordProvider('global', 'ordenes')

const {items} = await orders.paginate({
    page: 1, limit: 20,
    filters: [{field: 'estado', operator: 'eq', value: 'abierta'}],
})
await orders.create({cliente: 'Acme', estado: 'abierta'})
```

Desde otro sistema, con una [API key](/modules/identity/#api-keys):

```
GET /api/dynamic-entities/global/ordenes/records?filters=estado;eq;abierta
```

El primer parámetro es el ámbito: `global` o el nombre normalizado del tenant.

Si necesitás reaccionar a los cambios, los registros emiten los mismos [eventos](/modules/crud/backend#reaccionar-a-cambios-de-cualquier-entidad) que cualquier CRUD, con la entidad `DynamicEntityRecord`.

## Crear una definición desde código

Útil para que la aplicación nazca con alguna entidad ya publicada:

```ts
const service = DynamicEntityServiceFactory.instance
const draft = await service.create({
    identifier: 'ordenes', label: 'Órdenes', collection: 'ordenes',
    fields: [
        {name: 'cliente', label: 'Cliente', type: 'string', required: true, column: true, searchable: true},
        {name: 'estado', label: 'Estado', type: 'enum', options: ['abierta', 'cerrada'], filterable: true},
    ],
} as DynamicEntityInput)
await service.publish(String(draft._id))
```

Comprobá antes si existe: `create` falla con duplicados.

## Importar un CSV

Usá el nombre interno de cada campo como encabezado. Un encabezado desconocido rechaza el archivo entero; un error de validación rechaza solo su fila. Los informes y las exportaciones vencen a las 24 horas.

## Para tener en cuenta

- `PUT` y `PATCH` reemplazan completo un campo de tipo objeto. Enviá todos sus subcampos.
- Para vaciar un campo, enviá `null`.
- `DELETE /all` borra todos los registros del tenant y no considera filtros. Tiene su propio permiso, `deleteAll`.
