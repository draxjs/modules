# Crud

Crud es el corazón de Drax. Le da a cada entidad el listado, el formulario, la API y el acceso a datos, y deja puntos previstos para cambiar cada parte.

Las entidades que genera [Arch](/modules/arch/) ya lo usan: sus clases heredan de Crud y agregan solo la diferencia.

![Listado de personas, con filtros por fecha, columnas y botones de acción](/img/crud-listado.png)

## Qué trae cada entidad

**En la pantalla**

- Tabla o galería, con búsqueda, filtros, orden y columnas que elige cada usuario.
- Formulario para crear, editar y ver, con pestañas, menú o secciones.
- Exportación e importación en CSV y JSON.
- Agrupación por campo, para contar y sumar sin armar un reporte.
- Botones que aparecen según los permisos del usuario.

**En el backend**

- Endpoints REST, documentados en Swagger.
- Validación de entrada y salida, con errores por campo que el formulario muestra en su lugar.
- Separación de datos por tenant y por usuario.
- Un evento por cada cambio. La [auditoría](/modules/audit/) se apoya en ellos.

## La pieza que más vas a tocar

`ProductCrud.ts` describe la pantalla completa. Cada aspecto es un *getter* que devuelve un valor:

```ts
get fields(): IEntityCrudField[] {
  return [
    {name: 'name', type: 'string', label: 'name', default: '', md: 6},
    {name: 'price', type: 'number', label: 'price', default: null, md: 6},
  ]
}
get isImportable() { return true }
get dialogMaxWidth() { return '900px' }
```

El componente `Crud` lee esa definición y dibuja todo:

```vue
<crud :entity="ProductCrud.instance" />
```

Para la mayoría de los cambios alcanza con editar ese archivo.

## Del cambio chico al grande

Casi todo se puede cambiar sin reemplazar componentes ni sobrescribir métodos. Probá en este orden y quedate con el primero que alcance.

| | En la pantalla | En el backend |
| --- | --- | --- |
| 1 | Una opción de `EntityCrud` | Una opción del controller |
| 2 | Una opción del campo, la columna o el filtro | El schema Zod |
| 3 | Un slot de `Crud` | Un interceptor del service |
| 4 | Los eventos de `Crud`, o `useCrud` | Un interceptor del controller |
| 5 | El slot `form`, con un formulario propio | Un método y una ruta nuevos |
| 6 | Un componente nuevo | Sobrescribir la operación |

El último escalón tiene un costo: al sobrescribir una operación se pierden sus permisos, el tenant y los eventos, salvo que los repitas.

Cada columna tiene su página: [Personalizar la pantalla](./pantalla) y [Lógica en el backend](./backend).

## La API

Sobre la ruta de la entidad, por ejemplo `/api/products`:

| Pedido | Qué hace | Permiso |
| --- | --- | --- |
| `GET /` | Lista paginada | `view` |
| `GET /:id` | Un registro | `view` |
| `GET /find`, `/find-one`, `/search` | Otras búsquedas | `view` |
| `GET /group-by` | Cantidades y sumas por campo | `view` |
| `GET /export` | Archivo CSV o JSON | `view` |
| `POST /` y `POST /import` | Alta e importación | `create` |
| `PUT /:id` y `PATCH /:id` | Edición total y parcial | `update` |
| `DELETE /:id` | Baja | `delete` |

Cómo filtrar y paginar está en [Consultas y filtros](./consultas).

## Lo que necesita el servidor

- **Importar** requiere `@fastify/multipart`.
- **Descargar exportaciones** requiere las `MediaRoutes` de [Media](/modules/media/).

### Consultas guardadas

Permiten que cada usuario guarde sus columnas y filtros, y los comparta. Son opcionales. Para activarlas, registrá `CrudSavedQueryFastifyRoutes` y `CrudSavedQueryPermissions`, de `@drax/crud-back`. Si no las querés, devolvé `false` en `isSavedQueriesEnabled`.

## Para seguir

- [Personalizar la pantalla](./pantalla)
- [Lógica en el backend](./backend)
- [Consultas y filtros](./consultas)
