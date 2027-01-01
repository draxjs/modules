# Consultas y filtros

Las mismas consultas están disponibles en tres lugares, con el mismo vocabulario: el service en el backend, el provider en el frontend y la URL de la API.

## Desde el backend

```ts
const service = ProductServiceFactory.instance

await service.findById(id)
await service.findOneBy('name', 'Faro')

await service.find({
    filters: [{field: 'price', operator: 'gte', value: 100}],
    orderBy: 'price', order: 'desc', limit: 50,
})

await service.paginate({page: 1, limit: 20, search: 'faro'})
// {page, limit, total, items}
```

`find` sin `limit` devuelve **todo**. Ponelo siempre que la entidad pueda crecer.

### Modificar

| Método | Qué hace |
| --- | --- |
| `create(data)` | Crea un registro |
| `updatePartial(id, data)` | Cambia solo los campos enviados |
| `update(id, data)` | Reemplaza, y completa los ausentes con sus valores por defecto |
| `delete(id)` | Elimina |

Para cambiar un par de campos, usá `updatePartial`.

## Filtros

Un filtro es `{field, operator, value}`. Todos se combinan con «y». Los que comparten un `orGroup` se combinan entre sí con «o»:

```ts
// activos, y además baratos o sin precio
filters: [
    {field: 'status', operator: 'eq', value: 'active'},
    {field: 'price', operator: 'lt', value: 100, orGroup: 'precio'},
    {field: 'price', operator: 'empty', value: true, orGroup: 'precio'},
]
```

| Operador | Significado |
| --- | --- |
| `eq`, `ne` | Igual, distinto |
| `like` | Contiene el texto |
| `in`, `nin` | Está o no está en la lista |
| `gt`, `gte`, `lt`, `lte` | Mayor, mayor o igual, menor, menor o igual |
| `empty` | Sin valor |

Un filtro con valor vacío se ignora, salvo `empty`. Es cómodo en un formulario, pero peligroso en código: si `brandId` llega `undefined`, la consulta trae **todas** las marcas.

## Desde la API

Los filtros van en un solo parámetro, con la forma `campo;operador;valor`, separados por `|`:

```
GET /api/products?page=1&limit=20&orderBy=price&order=desc&filters=status;eq;active|price;gte;10
```

Un cuarto dato opcional es el grupo «o». Los valores de `in` y `nin` van separados por comas.

Los valores con caracteres especiales deben codificarse. Desde el frontend, el provider lo hace por vos:

```ts
await ProductProvider.instance.paginate({
    page: 1, limit: 20,
    filters: [{field: 'status', operator: 'eq', value: 'active'}],
})
```

Si no indicás `limit`, en el provider `paginate` trae 5 registros y `find`, 100.

## Agrupar, contar y sumar

`groupBy` cuenta registros por uno o más campos. Los campos numéricos no agrupan: **se suman**.

```ts
await service.groupBy({fields: ['brand', 'price']})
// una fila por marca, con count y la suma de price

await service.groupBy({fields: ['createdAt'], dateFormat: 'month'})
// cantidad por mes
```

`dateFormat` admite `year`, `month`, `week`, `day`, `hour`, `minute` y `second`. Si todos los campos son numéricos, devuelve una sola fila con el total.

No calcula promedios, mínimos ni máximos: para eso agregá un método al repositorio. Los [tableros](/modules/dashboard/) usan esta misma consulta.

## Endpoints opcionales

Arch no registra estas rutas, aunque el controller ya sabe responderlas:

| Ruta | Método del controller |
| --- | --- |
| `/ids/:ids` | `findByIds` |
| `/find-by/:field/:value` | `findBy` |
| `/find-one-by/:field/:value` | `findOneBy` |

Sumalas al archivo de rutas de la entidad si las necesitás:

```ts
fastify.get('/api/products/find-by/:field/:value', {schema: schemas.findBySchema},
    (req, rep) => controller.findBy(req, rep))
```

## Exportar e importar

En CSV o JSON, desde los botones de la pantalla o con `/export` y `/import`. La importación de CSV informa los errores de cada fila. En MongoDB, la exportación escribe las relaciones como ID y no con su nombre.
