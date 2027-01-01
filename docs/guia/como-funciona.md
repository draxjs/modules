# Cómo funciona

Esta página recorre las piezas de una aplicación Drax y cómo se conectan. Con esto vas a saber dónde poner cada cambio.

## Un módulo, hasta cuatro packages

Cada módulo de Drax se publica en partes, según dónde se usa:

| Sufijo | Dónde se usa | Qué trae |
| --- | --- | --- |
| `-back` | Servidor | Rutas, permisos, servicios y modelos |
| `-front` | Navegador, sin Vue | Cliente de la API y traducciones |
| `-vue` | Aplicación Vue | Pantallas, componentes y rutas |
| `-share` | Ambos lados | Tipos de TypeScript |

Por ejemplo, para administrar archivos usás `@drax/media-back` en el servidor y `@drax/media-vue` en la aplicación. No todos los módulos tienen las cuatro partes: Email, por ejemplo, es solo `@drax/email-back`.

## El recorrido de un request

Cuando alguien guarda un producto, el pedido pasa por estas capas:

<Flujo :pasos="[
  {titulo: 'Pantalla', texto: 'EntityCrud define campos, columnas y botones'},
  {titulo: 'Provider', texto: 'Llama a la API'},
  {titulo: 'Controller', texto: 'Permisos, tenant y usuario'},
  {titulo: 'Service', texto: 'Validación y reglas de negocio'},
  {titulo: 'Repository', texto: 'Lee y escribe en la base'},
]" />

Cada capa tiene una responsabilidad, y eso decide dónde va tu código:

| Si querés… | Va en… |
| --- | --- |
| Cambiar una columna, un campo o un botón | `cruds/ProductCrud.ts`, en el front |
| Cambiar cómo se ve una celda o un campo | `components/cruds/ProductCrud.vue`, en el front |
| Exigir un formato o un valor por defecto | `schemas/ProductSchema.ts`, en el back |
| Aplicar una regla que vale siempre | `services/ProductService.ts` |
| Aplicar una regla que depende de quién hace el pedido | `controllers/ProductController.ts` |
| Hacer una consulta que el CRUD no cubre | `repository/` |

Las clases generadas están casi vacías porque heredan el comportamiento de [Crud](/modules/crud/). Vos agregás solo la diferencia.

::: warning Los servicios no comprueban permisos
El control de permisos y de tenant ocurre en el controller. Si llamás a un service desde tu código, hacé antes esa comprobación.
:::

## Los archivos de una entidad

En el backend, dentro de `back/src/modules/<módulo>/`:

| Carpeta | Qué define |
| --- | --- |
| `interfaces/` | Los tipos de la entidad |
| `schemas/` | La validación con Zod: `ProductBaseSchema` para lo que entra y `ProductSchema` para lo que sale |
| `models/` | La colección de MongoDB y sus índices |
| `repository/` | El acceso a datos, en `mongo/` y `sqlite/` |
| `services/` | Las reglas de negocio |
| `factory/services/` | Crea el service con el repositorio del motor elegido |
| `permissions/` | Los permisos de la entidad |
| `controllers/` | La entrada de los requests |
| `routes/` | Los endpoints |

En el frontend, dentro de `front/src/modules/<módulo>/`:

| Carpeta | Qué define |
| --- | --- |
| `interfaces/` | Los tipos de la entidad |
| `providers/` | El cliente de su API |
| `cruds/` | La definición de la pantalla: campos, columnas, filtros y opciones |
| `components/cruds/` | El componente `Crud`, con tus slots |
| `comboboxes/` | Un selector de la entidad, para otros formularios |
| `pages/`, `routes/` | La página y su ruta, con el permiso que exige |
| `i18n/` | Los textos |

::: tip Un campo que se guarda pero no vuelve
`ProductSchema` descarta de la respuesta todo lo que no declara. Si agregás un campo a mano, sumalo también ahí.
:::

## Comunicación entre entidades

Una entidad usa a otra a través de su service, nunca de su repositorio:

```ts
const products = await ProductServiceFactory.instance.find({
    filters: [{field: 'brand', operator: 'eq', value: brandId}],
    limit: 50,
})
```

Así se respetan su validación y sus reglas. Para **reaccionar** a lo que pasa en otra entidad sin acoplarte a ella, escuchá los [eventos del CRUD](/modules/crud/backend#reaccionar-a-cambios-de-cualquier-entidad). La [auditoría](/modules/audit/) funciona de esa manera.

## El arranque

El backend hace siempre lo mismo, en este orden:

<Flujo :pasos="[
  {titulo: 'Configuración', texto: 'Lee las variables de entorno'},
  {titulo: 'Base de datos', texto: 'Abre la conexión'},
  {titulo: 'Permisos', texto: 'Carga el catálogo'},
  {titulo: 'Datos iniciales', texto: 'Roles, usuarios y ajustes'},
  {titulo: 'Servidor', texto: 'Identidad y rutas'},
]" />

El orden importa. Un rol no puede usar permisos que todavía no se cargaron, y las rutas necesitan que antes se haya identificado al usuario. En el scaffold, los primeros cuatro pasos están en `back/src/setup/SetupDrax.ts` y el último en `back/src/factories/FastifyServerFactory.ts`.

El detalle de cada módulo está en [Montar los módulos](./montar-los-modulos).
