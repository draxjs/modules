# Personalizar la pantalla

Esta página va de lo simple a lo complejo. Empezá por las opciones y pasá a los slots solo si hace falta.

Las opciones se definen como *getters* en el archivo `cruds/<Entidad>Crud.ts`.

## Elegir qué se puede hacer

| Opción | Qué muestra |
| --- | --- |
| `isCreatable`, `isEditable`, `isDeletable`, `isViewable` | Cada acción |
| `isItemEditable(item)`, `isItemDeletable(item)` | Editar o eliminar, según el registro |
| `isExportable`, `isImportable` | Exportar e importar |
| `isGroupable` | Agrupar y contar |
| `isColumnSelectable` | Elegir columnas |
| `isSavedQueriesEnabled` | Consultas guardadas |
| `isAiAssistable` | El asistente de [IA](/modules/ai/) en el formulario |
| `isRouteFormEnable` | Abrir el formulario en su propia URL |

Los botones además dependen del permiso del usuario. Ocultar uno no impide la acción: el backend la controla por su cuenta.

Un ejemplo que no permite editar lo ya aprobado:

```ts
isItemEditable(item: any) { return item.status !== 'approved' }
```

## El listado

```ts
get listMode() { return 'responsive' }          // tabla, y galería en pantallas chicas
get sortBy() { return 'createdAt' }
get sortOrder(): 'asc' | 'desc' { return 'desc' }
get selectedHeaders() { return ['name', 'price'] } // visibles al inicio
```

`headers` define las columnas disponibles y `selectedHeaders` las que se ven al entrar.

::: tip No veo mi columna nueva
Las columnas que eligió cada usuario quedan guardadas en su navegador. Restablecelas desde el selector de columnas.
:::

## Los filtros

Hay dos clases, y conviven:

- **Fijos**: los definís vos en `filters` y están siempre a la vista.
- **Dinámicos**: los arma cada usuario. Necesitan que la entidad esté registrada en `useEntityStore`.

```ts
get filters(): IEntityCrudFilter[] {
  return [
    {name: 'status', type: 'enum', label: 'status', default: null, operator: 'eq', enum: ['draft', 'active']},
    {name: 'createdAt', type: 'date', label: 'createdAt', default: null, operator: 'range'},
  ]
}
```

`range` dibuja un desde y un hasta, solo en fechas. Con `filterButtons` en `false`, el listado filtra al cambiar cada valor.

## El formulario

### Ordenar los campos

El ancho se indica en columnas de 1 a 12: `md: 6` ocupa la mitad en pantallas medianas. Para agrupar hay tres formas:

| Agrupación | Cuándo usarla | En la entidad | En el campo |
| --- | --- | --- | --- |
| Pestañas | Pocos grupos | `tabs` | `groupTab` |
| Menú lateral | Muchos grupos o nombres largos | `menus` | `groupMenu` |
| Secciones | Todo a la vista, una tarjeta debajo de otra | `sections` | `groupSection` |

```ts
get sections() { return ['DATOS', 'PRECIOS'] }
get fields(): IEntityCrudField[] {
  return [
    {name: 'name', type: 'string', label: 'name', default: '', groupSection: 'DATOS'},
    {name: 'price', type: 'number', label: 'price', default: null, md: 6, groupSection: 'PRECIOS'},
  ]
}
```

Un campo con un grupo que no declaraste **no se ve**.

### Validar y reaccionar

```ts
get rules(): IEntityCrudRules {
  return {name: [(v: any) => !!v || 'validation.required']}
}
get onInputs(): IEntityCrudOnInput {
  const store = useCrudStore(this.name) // de @drax/crud-vue
  return {price: (v: any) => store.setFormFieldValue('tax', v * 0.21)}
}
```

Estas reglas ayudan a quien completa el formulario. La validación que protege los datos es la del schema Zod, en el backend.

### Mostrar campos distintos según la operación

`fields` es la base. `createFields`, `updateFields`, `viewFields` y `deleteFields` permiten variar la lista al crear, editar, ver o eliminar.

### Opciones útiles por tipo

- **Texto largo**: `editor: 'html'` o `'markdown'` activa un editor.
- **Relación**: `addOnTheFly: true` permite crear el registro relacionado sin salir del formulario.
- **Lista de objetos**: `arrayObjectUI` elige entre `menu`, `accordion` y `chips`.
- **Opciones con texto distinto del valor**: tipo `select`, con `items: [{title, value}]`.
- **Fecha límite**: `endOfDay` guarda las 23:59:59 de ese día.

## Slots: cambiar una parte

Cuando una opción no alcanza, reemplazá solo la celda, el campo o el botón:

```vue
<crud :entity="ProductCrud.instance">
  <!-- una celda -->
  <template #item.price="{value}">$ {{ value }}</template>

  <!-- un campo del formulario -->
  <template #field.color="{modelValue, setValue}">
    <v-color-picker :model-value="modelValue" @update:model-value="setValue" />
  </template>

  <!-- un botón más en cada fila -->
  <template #item.actions="{item}">
    <v-btn icon="mdi-check" variant="text" @click="approve(item)" />
  </template>
</crud>
```

| Slot | Qué reemplaza o agrega |
| --- | --- |
| `item.<columna>` | El contenido de una celda |
| `item` | La tarjeta completa, en modo galería |
| `item.actions` | Botones extra por registro |
| `field.<campo>` | Un campo del formulario |
| `filter.<nombre>` | Un filtro fijo |
| `toolbar-left`, `toolbar`, `toolbar-right` | Zonas de la barra superior |
| `dialog-toolbar-actions` | Botones en el encabezado del formulario |
| `form` | El formulario entero |

En `item.<columna>`, usá `value?.name` para las relaciones: llega vacío si el registro relacionado no existe. Y un campo reemplazado con `field.<campo>` no aplica sus `rules`; pasáselas a tu componente.

## Manejar el CRUD desde tu código

Después de una acción propia, recargá el listado:

```ts
const {doPaginate} = useCrud(ProductCrud.instance)

async function approve(item: any) {
  await ProductProvider.instance.approve(item._id) // método agregado a tu provider
  doPaginate()
}
```

`useCrud` también abre el formulario con `onCreate()`, `onEdit(item)`, `onView(item)` y `onDelete(item)`. El componente `Crud` avisa lo que pasó con los eventos `created`, `updated`, `deleted`, `viewed` y `canceled`.

## Un formulario propio

Si necesitás un diseño totalmente distinto, usá el slot `form`. Seguís teniendo el diálogo, el guardado y el listado:

```vue
<script setup lang="ts">
const {form, onSubmit, onCancel} = useCrud(ProductCrud.instance)
</script>

<template>
  <crud :entity="ProductCrud.instance">
    <template #form>
      <product-form v-model="form" @submit="onSubmit" @cancel="onCancel" />
    </template>
  </crud>
</template>
```

Armá los campos con `CrudFormField`, que conserva tipos, etiquetas y errores del servidor. Validá antes de llamar a `onSubmit`.

Para una página sin listado, los mismos componentes sirven sueltos: `CrudFormField` recibe `field`, `entity` y `v-model`. Con `cast({})` obtenés los valores iniciales de un alta, y con `cast(cloneItem(registro))` los de una edición.

## Estilo de toda la aplicación

Los iconos y colores de los botones se configuran una sola vez, al arrancar:

```ts
configureCrudButtons({
  defaults: {variant: 'tonal', rounded: 'lg'},
  buttons: {
    delete: {icon: 'mdi-trash-can-outline', color: 'error'},
  },
})
```

Un `color` en `defaults` reemplaza también los de ver, editar y eliminar.

Para una sola entidad están `toolbarClass`, `tableDensity`, `tableStriped`, `cardClass` y las demás opciones de estilo. Si necesitás CSS, apoyate en las clases `crud-*`, como `.crud-list-table__toolbar` o `.crud-dialog__card`.

## Ver todas las opciones

Son unas 70. Están en `crud-vue/src/cruds/EntityCrud.ts`, cada una con su valor por defecto.
