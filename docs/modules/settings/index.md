# Settings

Settings guarda en la base la configuración que un administrador tiene que poder cambiar sin tocar el servidor: el nombre de la aplicación, un límite, un texto legal, una función que se activa o no.

![Pantalla de ajustes, agrupados por categoría](/img/ajustes.png)

## ¿Ajuste o variable de entorno?

| Ajuste | [Variable de entorno](/referencia/variables-de-entorno) |
| --- | --- |
| Lo cambia un administrador | Lo cambia quien despliega |
| Varía con el uso del sistema | Define la infraestructura |
| Se aplica sin reiniciar | Requiere reiniciar |
| «Descuento máximo» | «Conexión a la base» |

Un ajuste es global: no hay valores por usuario ni por tenant.

## Agregar un ajuste

Se definen en código, en el arranque. La pantalla los edita, pero no los crea.

```ts
const settings: ISettingBase[] = [
    {category: 'General', key: 'APP_NAME', label: 'Nombre', type: 'string', value: 'Mi App', public: true},
    {category: 'Ventas', key: 'MAX_DISCOUNT', label: 'Descuento máximo', type: 'number', value: 10,
        suffix: '%', public: false},
    {category: 'Ventas', key: 'CURRENCY', label: 'Moneda', type: 'enum', options: ['ARS', 'USD'],
        value: 'ARS', public: true},
]
for (const setting of settings) await SettingServiceFactory().createOrUpdate(setting)
```

`createOrUpdate` crea el ajuste la primera vez. Después actualiza su etiqueta o categoría, pero **conserva el valor** que cargó el administrador. Por eso, cambiar `value` en el código no afecta a una instalación que ya existe.

Pasá el valor con su tipo real: `true`, no `'true'`.

| Tipo | Para |
| --- | --- |
| `string`, `longString` | Texto |
| `number`, `boolean` | Número, sí o no |
| `enum`, `enumList` | Una o varias opciones |
| `stringList`, `numberList` | Listas libres |
| `password`, `secret` | Valores que se muestran tapados |
| `ref` | Un registro de otra entidad |

Con `regex` podés validar el formato de lo que se cargue en la pantalla.

## Leerlo

En el backend, con cache:

```ts
const maxDiscount = Number(await SettingServiceFactory().cacheValue('MAX_DISCOUNT') ?? 0)
```

En el frontend:

```ts
const settingStore = useSettingStore()
const appName = computed(() => settingStore.getSettingValueByKey('APP_NAME') ?? 'Mi App')
```

Definí siempre un valor por defecto, porque un ajuste inexistente no da error.

## Quién puede ver cada uno

| Definición | Lo recibe |
| --- | --- |
| `public: true` | Cualquiera, incluso sin sesión |
| `public: false` | Todo usuario con sesión |
| `password` o `secret`, sin `permission` | Quien tenga `setting:sensitive` |
| Con `permission` | Solo quien tenga ese permiso |

::: danger Secretos
`password` y `secret` se ocultan en la pantalla, pero se guardan en **texto plano**. Nunca los marques `public: true`. Si nadie tiene que editarlo, dejalo en una variable de entorno.
:::

Estas reglas valen para la API. En el backend, `SettingService` lee cualquiera.

## Quién puede cambiarlos

`setting:manage` abre la pantalla y `setting:update` permite editar. Quien tiene `setting:update` puede cambiar **cualquier** ajuste. Cada cambio queda en la [auditoría](/modules/audit/).

## Ponerlo en marcha

El scaffold ya lo incluye. Si lo montás vos:

- En el backend, `SettingPermissions`, la definición de los ajustes y `SettingRoutes`.
- En el frontend, `SettingRoutes`, `SettingI18nMessages` y la carga inicial, después de restaurar la sesión:

```ts
const {fetchSettings, suscribeAuth} = useSetting()
await suscribeAuth() // recarga al iniciar o cerrar sesión
await fetchSettings()
```

## Cambiar o quitar un ajuste desde código

```ts
const service = SettingServiceFactory()

const currency = await service.findByKey('CURRENCY')
if (currency) await service.updateValue(currency._id, 'USD', 'by system')

const old = await service.findByKey('OLD_KEY')
if (old) await service.delete(old._id)
```

Quitarlo de la lista no lo borra de la base.

## Para tener en cuenta

- Con varios procesos y sin Redis, un cambio tarda hasta 20 segundos en verse en todos.
- Los demás usuarios lo ven al recargar la página.
- Con SQLite, los números vuelven como texto: convertilos con `Number`.
