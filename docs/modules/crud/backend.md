# Lógica en el backend

El controller y el service de una entidad ya saben leer, crear, editar y borrar. Tu código se engancha antes o después de cada operación, sin reescribirla.

## Service o controller

La pregunta que define dónde va una regla es **si depende de quién hace el pedido**.

| Va en el service | Va en el controller |
| --- | --- |
| Vale siempre, venga de donde venga | Necesita el usuario o el request |
| «El código se guarda en mayúsculas» | «Guardar quién lo modificó» |
| Se ejecuta también al llamarlo desde otro módulo | Se ejecuta solo en la API |

## Interceptores del service

Declaralos como **propiedad con función flecha**. Como método, TypeScript da error.

```ts
class ProductService extends AbstractService<IProduct, IProductBase, IProductBase> {
    transformCreate = async (data: IProductBase) => ({...data, name: data.name.trim()})

    onCreated = async (product: IProduct) => {
        // avisar, sumar un contador, crear algo relacionado
    }
}
```

| Interceptor | Cuándo corre |
| --- | --- |
| `transformCreate`, `transformUpdate`, `transformUpdatePartial` | Con los datos ya validados, antes de guardar |
| `transformRead` | Sobre cada registro leído |
| `onCreated`, `onUpdated`, `onUpdatedPartial`, `onDeleted` | Después de guardar |

## Interceptores del controller

Reciben el `request`, con la identidad en `request.rbac`:

```ts
class ProductController extends AbstractFastifyController<IProduct, IProductBase, IProductBase> {
    async preUpdate(request: CustomRequest, payload: any) {
        return {...payload, updatedBy: request.rbac.userId}
    }

    async preDelete(request: CustomRequest, item: IProduct) {
        if (item.status === 'active') throw new BadRequestError('El producto está activo')
        return item
    }
}
```

| Interceptor | Para qué sirve |
| --- | --- |
| `preCreate`, `preUpdate`, `preUpdatePartial` | Completar o rechazar. **Devolvé siempre el payload** |
| `preDelete` | Impedir una baja, lanzando un error |
| `preRead` | Agregar filtros fijos a las lecturas. Devolvé los filtros. No corre al leer por ID |
| `postCreate`, `postUpdate`, `postUpdatePartial`, `postDelete` | Actuar con el cambio ya guardado |
| `postRead` | Ajustar cada registro de una respuesta |

Un alta recorre este camino:

<Flujo :pasos="[
  {titulo: 'preCreate'},
  {titulo: 'Validación', texto: 'Zod de entrada'},
  {titulo: 'transformCreate'},
  {titulo: 'Guardar'},
  {titulo: 'onCreated'},
  {titulo: 'Evento', texto: 'Auditoría y otros'},
  {titulo: 'postCreate'},
]" />

::: warning Un error después de guardar
Si `postCreate` falla, el cliente recibe un error, pero el registro **ya existe**.
:::

## Acceso por tenant y por usuario

Seis opciones del controller definen de quién es cada registro. Arch las activa si la entidad tiene los campos.

| Opción | Efecto |
| --- | --- |
| `tenantFilter`, `userFilter` | Limitan los listados a lo propio |
| `tenantSetter`, `userSetter` | Asignan el dueño al crear e impiden cambiarlo |
| `tenantAssert`, `userAssert` | Rechazan leer por ID, editar o borrar algo ajeno |
| `tenantField`, `userField` | Nombre del campo dueño |

La idea general está en [Permisos y tenants](/guia/permisos-y-tenants).

## Una acción que no es un CRUD

Aprobar, enviar o cerrar merecen su propio endpoint. Cuatro cosas no pueden faltar: el permiso, el tenant, el evento y `replyError`.

```ts
async approve(request: CustomRequest, reply: FastifyReply) {
    try {
        request.rbac.assertPermission('product:approve')
        const item = await this.service.findById(request.params.id)
        if (!item) throw new NotFoundError()
        this.assertUserAndTenant(item, request.rbac)
        const updated = await this.service.updatePartial(request.params.id, {approved: true})
        await this.onUpdated(request, item, updated) // emite el evento: queda auditado
        return updated
    } catch (e) {
        return this.replyError(e, reply) // no omitas el return
    }
}
```

Después, la ruta y el permiso:

```ts
fastify.post('/api/products/:id/approve', (req, rep) => controller.approve(req, rep))
```

Recordá sumar `product:approve` al enum de permisos de la entidad.

## Reaccionar a cambios de cualquier entidad

Cada alta, edición, baja y exportación emite un evento. Escuchalo para integrar módulos sin acoplarlos:

```ts
CrudEventEmitter.getInstance().on('crud:event', (event: IDraxCrudEvent) => {
    if (event.entity === 'Product' && event.action === 'updated') {
        // event.preItem y event.postItem: el registro antes y después
    }
})
```

Los eventos salen del **controller**. Un cambio hecho llamando al service desde código no los emite y, por lo tanto, no queda auditado.

## Consultas propias

Cuando los filtros no alcancen, agregá un método al repositorio y a su interfaz, y llamalo desde el service. Así el acceso a la base queda siempre en el mismo lugar.

Antes, mirá en [Consultas y filtros](./consultas) si ya está resuelto.
