# Tu primera entidad

Vamos a sumar un catálogo de productos con sus marcas: base de datos, API, permisos y pantalla. El tutorial parte del scaffold de [Primeros pasos](./primeros-pasos).

<Flujo :pasos="[
  {titulo: 'Describir', texto: 'El esquema de cada entidad'},
  {titulo: 'Generar', texto: 'Arch escribe los archivos'},
  {titulo: 'Conectar', texto: 'Rutas, permisos y menú'},
  {titulo: 'Personalizar', texto: 'Solo lo que haga falta'},
]" />

## 1. Describir las entidades

Un producto pertenece a una marca, así que necesitamos dos esquemas. Crealos en `arch/src/schemas/inventory/`.

::: code-group

```ts [BrandSchema.ts]
import type {IEntitySchema} from '@drax/arch'

const schema: IEntitySchema = {
    module: 'inventory',
    name: 'Brand',
    apiBasePath: 'brands',
    schema: {
        name: {type: 'string', required: true, unique: true, index: true, search: true, header: true},
    },
}

export default schema
```

```ts [ProductSchema.ts]
import type {IEntitySchema} from '@drax/arch'

const schema: IEntitySchema = {
    module: 'inventory',
    name: 'Product',
    apiBasePath: 'products',
    schema: {
        name: {type: 'string', required: true, unique: true, index: true, search: true, header: true},
        price: {type: 'number', unique: false, index: false, header: true},
        status: {type: 'enum', enum: ['draft', 'active', 'discontinued'], default: 'draft',
            unique: false, index: false, header: true},
        brand: {type: 'ref', ref: 'Brand', refDisplay: 'name', unique: false, index: false, header: true},
    },
}

export default schema
```

:::

Cada opción tiene un efecto visible: `search` incluye el campo en el buscador, `header` lo muestra como columna y `ref` crea la relación con la otra entidad. La lista completa está en [Arch](/modules/arch/).

Registralos en `arch/src/index.ts`:

```ts
import {ArchGenerator} from '@drax/arch'
import BrandSchema from './schemas/inventory/BrandSchema'
import ProductSchema from './schemas/inventory/ProductSchema'

const generator = new ArchGenerator([BrandSchema, ProductSchema])
generator.build()
```

## 2. Generar el código

```bash
cd arch
npm install
npm run build       # escribe los archivos en arch/output/
npm run copy:safe   # copia a back/ y front/ solo los que no existen
```

Ahora tenés un módulo `inventory` en `back/src/modules/` y otro en `front/src/modules/`.

::: danger No uses `copy:force` para actualizar
`copy:force` pisa los archivos de **todos** los módulos que estén en `output/`, con tus personalizaciones incluidas.
:::

## 3. Conectar el backend

Registrá las rutas en `back/src/factories/FastifyServerFactory.ts`:

```ts
import {BrandFastifyRoutes} from '../modules/inventory/routes/BrandRoutes.js'
import {ProductFastifyRoutes} from '../modules/inventory/routes/ProductRoutes.js'

// junto a las demás rutas locales
server.fastifyRegister(BrandFastifyRoutes)
server.fastifyRegister(ProductFastifyRoutes)
```

Y sumá los permisos a la lista de `back/src/setup/InitializePermissions.ts`:

```ts
import {BrandPermissions} from '../modules/inventory/permissions/BrandPermissions.js'
import {ProductPermissions} from '../modules/inventory/permissions/ProductPermissions.js'

// dentro del arreglo de permisos
...Object.values(BrandPermissions),
...Object.values(ProductPermissions),
```

Al reiniciar el backend, los endpoints de `/api/brands` y `/api/products` aparecen en `/api/docs`. El rol de `root` recibe todos los permisos en cada arranque, así que ya puede usarlos.

## 4. Conectar el frontend

Son cuatro archivos de `front/src/`:

::: code-group

```ts [router/modules-routes.ts]
import inventoryRoutes from '../modules/inventory/routes/index.js'

const modulesRoutes = [
  ...baseRoutes,
  ...googleRoutes,
  ...inventoryRoutes,
]
```

```ts [i18n/modules-I18n.ts]
import inventoryI18n from '../modules/inventory/i18n/index'

const modulesI18n = merge.all([
  baseI18n,
  inventoryI18n,
]) as LocaleMessages<never>
```

```ts [menu/index.ts]
// un ítem más en el menú
{
  icon: 'mdi-package-variant',
  text: 'Inventario',
  gallery: true,
  children: [
    {icon: 'mdi-tag', text: 'brand.menu', link: {name: 'BrandCrudPage'}, gallery: true, permission: 'brand:manage'},
    {icon: 'mdi-cube', text: 'product.menu', link: {name: 'ProductCrudPage'}, gallery: true, permission: 'product:manage'},
  ],
},
```

```ts [setup/SetupEntities.ts]
import BrandCrud from '../modules/inventory/cruds/BrandCrud'
import ProductCrud from '../modules/inventory/cruds/ProductCrud'

// dentro de setupEntities()
entityStore.addEntity(BrandCrud.instance)
entityStore.addEntity(ProductCrud.instance)
```

:::

Cerrá sesión y volvé a entrar, para que tu usuario tome los permisos nuevos. En el menú ya están las dos pantallas, con búsqueda, filtros, exportación y formulario.

## 5. Personalizar

Los textos se generan iguales al nombre de cada campo. Traducilos en `front/src/modules/inventory/i18n/Product-i18n.ts`.

Para mostrar el precio con formato, usá un slot en `front/src/modules/inventory/components/cruds/ProductCrud.vue`:

```vue
<crud :entity="ProductCrud.instance">
  <template #item.price="{value}">$ {{ value }}</template>
</crud>
```

Para una regla de negocio, sumá un interceptor en `back/src/modules/inventory/services/ProductService.ts`. Este guarda los nombres sin espacios sobrantes:

```ts
class ProductService extends AbstractService<IProduct, IProductBase, IProductBase> {
    // ...constructor generado
    transformCreate = async (data: IProductBase) => ({...data, name: data.name.trim()})
}
```

No hizo falta reescribir la tabla, el formulario ni el endpoint. Ese es el criterio en Drax: **cambiar la parte que necesitás y dejar el resto como está**.

## Qué sigue

- [Cómo funciona](./como-funciona): qué hace cada archivo que se generó.
- [Personalizar la pantalla](/modules/crud/pantalla): columnas, pestañas, filtros y slots.
- [Lógica en el backend](/modules/crud/backend): interceptores, acciones propias y eventos.
- [Permisos y tenants](./permisos-y-tenants): que otros usuarios, además de `root`, puedan entrar.
