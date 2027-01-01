# Dashboard

Dashboard arma tableros con gráficos, totales y listados sobre tus entidades, sin escribir consultas.

![Tablero con una torta por país, barras por mes, una tabla de sumas y un listado](/img/dashboard.png)

Cada tarjeta se alimenta de una entidad que ya tenga su CRUD. Usa su API, así que respeta los permisos y el tenant de quien mira: dos personas pueden ver números distintos.

## Dos formas de usarlo

| | Tablero en código | Tablero guardado |
| --- | --- | --- |
| Quién lo arma | Vos | Un administrador, desde la pantalla |
| Dónde vive | En el proyecto | En la base de datos |
| Permite | Filtros que cambian, como «este mes» | Editarse sin desplegar |
| Necesita el backend del módulo | No | Sí |

## Tipos de tarjeta

Una tarjeta **`groupBy`** cuenta registros por uno o más campos. Se ve de cinco maneras:

| `render` | Muestra |
| --- | --- |
| `table` | Cantidad, porcentaje y **sumas** de los campos numéricos |
| `lines` | Evolución. Una línea por cada campo numérico o, si no hay, la cantidad |
| `pie`, `bars`, `gallery` | Solo la cantidad |

Para mostrar importes, entonces, usá `table` o `lines`.

Una tarjeta **`paginate`** muestra los primeros 10 registros, con las columnas que elijas. No cambia de página.

## Un tablero en código

```ts
export function createSalesDashboard(filters: IDashboardCard['filters'] = []): IDashboardBase {
  const base = {entity: 'Sale', entityInstance: SaleCrud.instance, filters}
  const layout = {cols: 12, sm: 12, md: 6, lg: 6, height: 400, cardVariant: 'outlined' as const}
  return {
    identifier: 'sales',
    title: 'Ventas',
    cards: [
      {...base, layout, type: 'groupBy', title: 'Por mes',
        groupBy: {fields: ['date'], dateFormat: 'month', render: 'bars'}},
      {...base, layout, type: 'groupBy', title: 'Importe por zona',
        groupBy: {fields: ['zone', 'amount'], render: 'table'}},
    ],
  }
}
```

```vue
<script setup lang="ts">
const dashboard = ref(createSalesDashboard())
</script>

<template>
  <dashboard-view :dashboard="dashboard" />
</template>
```

Tres detalles evitan los problemas más comunes:

- Usá una **función** y no una constante, porque el CRUD necesita que Pinia ya esté instalado.
- Indicá siempre `render`. Sin él, la tarjeta queda vacía.
- Dejá al menos 400 de `height` en los gráficos.

## Filtrar todo el tablero

Compartí el mismo arreglo de filtros entre las tarjetas. Al cambiar un valor, se recargan solas:

```vue
<script setup lang="ts">
const filters = ref([
  {field: 'date', operator: 'gte', value: null as Date | null},
  {field: 'date', operator: 'lte', value: null as Date | null},
])
const dashboard = ref(createSalesDashboard(filters.value))
</script>

<template>
  <v-date-input v-model="filters[0].value" label="Desde" />
  <v-date-input v-model="filters[1].value" label="Hasta" />
  <dashboard-view :dashboard="dashboard" />
</template>
```

El selector entrega las fechas a las 00:00. Para incluir el último día completo, llevá la segunda a las 23:59:59.

## Tableros guardados

Se administran en `/crud/dashboard` y se editan en `/dashboard/config/<identificador>`, donde las tarjetas se agregan, ordenan y ensanchan.

Para habilitarlos:

- En el backend, registrá `DashboardRoutes` y `DashboardPermissions`.
- En el frontend, sumá `DashboardCrudRoute` y `DashboardI18nMessages`.
- Registrá en `useEntityStore` cada entidad que se pueda graficar. Una tarjeta con una entidad sin registrar **rompe el tablero completo**.

Son globales: no hay tableros por usuario ni por tenant. Las pantallas del módulo piden `dashboard:manage` y `dashboard:view`, y cada tarjeta, el `view` de su entidad.

Para mostrarle uno a quien no los administra, hacé una página propia:

```ts
const found = await DashboardProvider.instance.findOne({
  filters: [{field: 'identifier', operator: 'eq', value: 'sales'}],
})
if (found?._id) dashboard.value = found
```

## Otro tipo de gráfico

`useDashboardCard(() => card)` te da los datos ya agrupados y vos los dibujás como quieras. Pasale una función, así sigue los cambios de la tarjeta.

## Lo que no hace

No calcula promedios, mínimos ni máximos, no guarda fechas relativas como «últimos 30 días» ni se actualiza solo. Agrupar por un campo con muchos valores distintos, como un nombre, da un gráfico ilegible: no hay límite de grupos.
