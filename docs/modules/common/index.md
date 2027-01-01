# Common

Common reúne las piezas que comparten todos los módulos: errores, configuración, cache, conexión a la base, cliente HTTP y algunos componentes de interfaz. Está siempre instalado.

Mientras trabajes con entidades generadas, casi no lo vas a notar. Lo usás directamente cuando escribís **código propio**: un endpoint, una integración, una pantalla que no es un CRUD.

## Errores

Lanzá el error que describe lo que pasó. El controller lo convierte en la respuesta HTTP correcta y el frontend recibe un formato conocido.

```ts
class InvoiceActionController extends CommonController {
    async approve(request, reply) {
        try {
            request.rbac.assertPermission('invoice:approve')
            const invoice = await InvoiceServiceFactory.instance.findById(request.params.id)
            if (!invoice) throw new NotFoundError()
            if (!invoice.total) throw new ValidationError([{field: 'total', reason: 'validation.required'}])
            return await InvoiceServiceFactory.instance.updatePartial(invoice._id, {approved: true})
        } catch (e) {
            return this.replyError(e, reply)
        }
    }
}
```

| Situación | Error | Código |
| --- | --- | --- |
| Pedido mal formado | `BadRequestError`, `InvalidIdError`, `LimitError`, `UploadFileError` | 400 |
| Sin sesión | `UnauthorizedError` | 401 |
| Sin permiso | `ForbiddenError` | 403 |
| No existe | `NotFoundError` | 404 |
| Operación deshabilitada | `MethodNotAllowedError` | 405 |
| Datos inválidos, campo por campo | `ValidationError` | 422 |
| Falla interna | `InternalServerError` | 500 |

Cualquier error que no sea de Drax responde 500, incluidos los de Zod y Mongoose. Convertilos antes, por ejemplo con `ZodErrorToValidationError`.

### Mostrarlos en un formulario

Los errores de validación llegan ordenados por campo:

```ts
const {$ta} = useI18nValidation()
const errors = ref<IClientInputError>({})

try {
    await client.post('/api/invoice', form.value)
} catch (e) {
    if (e instanceof ClientError) errors.value = e.inputErrors ?? {}
}
// <v-text-field v-model="form.total" :error-messages="$ta(errors.total)" />
```

En el front, `ClientError` corresponde a los códigos 4xx, `ServerError` a los 5xx y al tiempo agotado, y `NetworkError` a la falta de conexión.

## Configuración

`DraxConfig` lee variables de entorno con un tipo y un valor por defecto:

```ts
const limit = DraxConfig.getOrLoad('BILLING_LIMIT', 'number', 100)
```

Recuerda el primer valor que lee: un cambio posterior en el entorno requiere reiniciar. Para valores que un administrador deba cambiar en caliente, usá [Settings](/modules/settings/).

## Cache

Para no repetir una consulta lenta:

```ts
const cache = new DraxCache<IRate>({namespace: 'billing:rate', ttl: 60_000}) // milisegundos

const rate = await cache.getOrLoad(currency, (key) => fetchRate(key))
await cache.delete(currency) // cuando el dato cambia
```

Guarda en memoria o, si definís `DRAX_CACHE_REDIS_URL`, en Redis. El código no cambia, pero hay diferencias:

- En memoria, cada proceso tiene su propia cache. Con varias instancias, usá Redis.
- Redis guarda JSON, así que las fechas vuelven como texto.
- Poné siempre un `namespace`. Sin él, `clear()` vacía la base de Redis **completa**.

## Llamar a la API

El cliente compartido ya envía la sesión del usuario:

```ts
const client = HttpRestClientFactory.getInstance()
const report = await client.get('/api/report', {params: {year: 2026}})
```

Para subir un `FormData`, quitá el `content-type`, así lo completa el navegador: `{removeHeaders: ['content-type']}`.

Para llamar a una **API externa**, creá un `HttpRestClient` propio. El compartido le mandaría el token de tus usuarios.

## Base de datos

La conexión se abre una vez, al arrancar:

```ts
LoadCommonConfigFromEnv()
if (DraxConfig.getOrLoad(CommonConfig.DbEngine) === COMMON.DB_ENGINES.MONGODB) {
    const conector = new MongooseConector(DraxConfig.getOrLoad(CommonConfig.MongoDbUri))
    await conector.connect()
}
```

Si MongoDB no responde, `connect()` no falla: lo registra y reintenta cada 5 segundos. Importá siempre `mongoose` desde `@drax/common-back`, para compartir esa conexión.

## Menú según permisos

`SidebarMenu` y `GalleryMenu` muestran solo lo que el usuario puede abrir:

```ts
const menu: IMenuItem[] = [{
    icon: 'mdi-cash', text: 'menu.billing', gallery: true, auth: true,
    children: [
        {icon: 'mdi-file', text: 'menu.invoices', link: {name: 'InvoiceCrudPage'},
            gallery: true, permission: 'invoice:manage'},
    ],
}]
// <sidebar-menu :menu="menu" />
```

`auth` pide sesión, `permission` pide además ese permiso y `gallery` lo incluye en las tarjetas de `GalleryMenu`.

## Otras utilidades

| Necesitás… | Usá… |
| --- | --- |
| Conservar los registros borrados | `MongooseSoftDelete` |
| Ejecutar algo pesado sin frenar el servidor | `WorkerHandler` |
| Guardar un archivo sin registrarlo | `StoreManager`. Si necesita URL, usá [Media](/modules/media/) |
| Formatear fechas | `formatDate`, `formatDateTime` |
| Esperar a que el usuario termine de escribir | `debounce` |
| Copiar al portapapeles | `useCopy` |
| Elegir un icono o un color | `IconCombobox`, `ColorCombobox` |
| Mostrar una miniatura o un PDF | `DraxImagePreview` |
| Mostrar un dato destacado | `DraxInfoItem` |

`MongooseSoftDelete` no oculta los borrados por su cuenta: filtralos con `Model.find().isDeleted(false)`.

## Para seguir

- [Variables de entorno](/referencia/variables-de-entorno#base)
- [Consultas y filtros](/modules/crud/consultas)
