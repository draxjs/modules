# Arch

Arch es el generador de entidades. A partir de un esquema escribe todos los archivos de una entidad, del modelo de datos a la pantalla, siempre con la misma forma.

Es el punto de partida de **toda** entidad nueva, incluso de las que no van a tener pantalla ni endpoints. Se usa solo en desarrollo, desde la carpeta `arch/` del proyecto.

Si todavía no lo usaste, el tutorial [Tu primera entidad](/guia/primera-entidad) lo muestra de punta a punta.

## Qué hace y qué no

| Hace | No hace |
| --- | --- |
| Genera back y front, con validación, permisos e i18n | Conectar la entidad a la app: rutas, permisos y menú se suman a mano |
| Configura las relaciones entre entidades | Combinar cambios con archivos que ya personalizaste |
| Activa el aislamiento por tenant o usuario, si declarás esos campos | Generar lógica de negocio |

## El esquema

```ts
import type {IEntitySchema} from '@drax/arch'

const schema: IEntitySchema = {
    module: 'inventory',       // carpeta del módulo
    name: 'Product',           // singular y en PascalCase
    apiBasePath: 'products',   // se publica en /api/products
    tabs: ['MAIN', 'MANAGE'],  // pestañas del formulario
    schema: {
        name: {type: 'string', required: true, unique: true, index: true, search: true, header: true, groupTab: 'MAIN'},
        brand: {type: 'ref', ref: 'Brand', refDisplay: 'name', unique: false, index: false, header: true, groupTab: 'MAIN'},
        tenant: {type: 'ref', ref: 'Tenant', refDisplay: 'name', unique: false, index: true, groupTab: 'MANAGE'},
    },
}

export default schema
```

Elegí bien `name` desde el principio: define clases, archivos, permisos, colección y rutas. Cambiarlo después obliga a corregir todo eso.

### Opciones de la entidad

| Opción | Para qué sirve | Por defecto |
| --- | --- | --- |
| `name`, `module` | Nombre y carpeta | Obligatorias |
| `schema` | Los campos | Obligatoria |
| `apiBasePath` | Ruta de la API, sin `/api/` | `name` en minúsculas |
| `collectionName` | Colección de MongoDB | `name` |
| `apiTag` | Grupo en Swagger | `module` |
| `identifier` | Campo que identifica un registro | `_id` |
| `tabs`, `menus` | Pestañas o menú lateral del formulario | Sin grupos |
| `tenantField`, `userField` | Campo del dueño, si no usa los nombres habituales | `tenant`; `user` o `createdBy` |

### Tipos de campo

| Necesitás guardar… | Tipo |
| --- | --- |
| Texto corto, largo o una clave | `string`, `longString`, `password` |
| Número, sí o no, fecha | `number`, `boolean`, `date` |
| Una o varias opciones fijas | `enum`, `array.enum` |
| Una relación con otra entidad | `ref`, `array.ref` |
| El texto de otra entidad, sin relación | `refvalue`, `array.refvalue` |
| Un grupo de datos, o una lista de grupos | `object`, `array.object` |
| Datos sin estructura fija | `record`, `array.record` |
| Un archivo | `file` (solo la URL) o `fullFile` (con nombre, tamaño y tipo) |
| Varios archivos | `array.fullFile` |
| Listas simples | `array.string`, `array.number` |

::: tip `ref` o `refvalue`
Usá `ref` casi siempre: guarda el ID y devuelve los datos actuales. `refvalue` copia un texto, que **no** se actualiza si cambia en la otra entidad.
:::

### Opciones de campo

| Opción | Efecto |
| --- | --- |
| `required` | Obligatorio en la validación, en la base y en el formulario |
| `unique`, `index` | Restricción e índice en la base |
| `search` | Lo incluye en la búsqueda de texto |
| `header` | Lo muestra como columna |
| `default` | Valor inicial |
| `enum`, `ref`, `refDisplay`, `refValue`, `schema` | Datos que pide cada tipo |
| `groupTab`, `groupMenu` | Pestaña o menú donde va |
| `smCol`, `mdCol`, `lgCol`, `xlCol` | Ancho en el formulario, de 1 a 12 |
| `hint`, `placeholder`, `readonly`, `permission` | Ayudas, solo lectura y permiso para verlo |

Si la entidad relacionada no tiene un campo `name`, declará `refDisplay`: la respuesta de la API lo exige.

## Campos que activan comportamiento

- `tenant`: cada organización ve solo sus registros.
- `user` o `createdBy`: cada usuario ve solo los suyos. **Ni siquiera un administrador ve los ajenos** hasta que agregues el permiso `viewAll`; ver [Permisos y tenants](/guia/permisos-y-tenants#datos-de-cada-usuario).
- `createdAt` y `updatedAt`: no los declares. Se guardan siempre.

## Generar y copiar

| Comando | Qué hace |
| --- | --- |
| `npm run build` | Escribe los archivos en `output/` |
| `npm run copy:safe` | Copia al back y al front solo los que no existen |
| `npm run copy:force` | Copia todo y **pisa** lo existente, en todos los módulos |

Trabajá siempre sobre `src/modules/`. La carpeta `output/` se regenera en cada build.

## Agregar un campo a una entidad existente

Arch no combina cambios, así que este caso se resuelve a mano:

1. Agregá el campo al esquema y ejecutá `npm run build`.
2. Compará `output/` con tu módulo y pasá las diferencias.
3. En el back, revisá `interfaces`, `schemas`, `models` y `repository/sqlite`. Si el campo se busca o es una relación, también `repository/mongo`.
4. En el front, revisá `interfaces`, `cruds` e `i18n`.

## Revisá después de generar

- **Exportación.** `exportHeaders` incluye todos los campos, salvo las contraseñas. Quitá los que no deban salir en un archivo.
- **Consultas guardadas.** El botón queda activo, pero necesita [sus rutas y permisos](/modules/crud/#consultas-guardadas).
- **Referencias de otro módulo.** El import apunta a la misma carpeta. Corregilo si la entidad relacionada está en otra. `User`, `Tenant` y `Role` se resuelven solos.
- **Módulos que ya existían.** `copy:safe` no toca los `index.ts` de `routes/` e `i18n/`: agregá ahí la entidad nueva.

## Para seguir

- [Crud](/modules/crud/): personalizar lo que se generó.
- [Cómo funciona](/guia/como-funciona#los-archivos-de-una-entidad): qué hace cada archivo.
