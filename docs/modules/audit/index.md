# Audit

Audit guarda quién hizo cada cambio, cuándo, desde dónde y qué valores modificó. Se conecta una vez y desde ese momento cubre **todas** las entidades, sin tocarlas.

![Detalle de una auditoría, con el valor anterior y el nuevo de cada campo](/img/auditoria.png)

## Cómo funciona

<Flujo :pasos="[
  {titulo: 'Alguien cambia algo', texto: 'Por la API'},
  {titulo: 'El CRUD avisa', texto: 'Emite un evento'},
  {titulo: 'Audit compara', texto: 'Antes contra después'},
  {titulo: 'Se guarda', texto: 'Solo lo que cambió'},
]" />

Registra altas, ediciones, bajas, exportaciones e inicios de sesión. También las acciones propias que vos emitas.

Cada registro incluye usuario, rol, tenant, IP, navegador, sesión y, si corresponde, la API key. Las contraseñas, tokens y secretos se reemplazan por `***`.

## Ponerlo en marcha

El scaffold ya lo incluye. Lo esencial es escuchar los eventos, **una sola vez**, después de conectar la base:

```ts
CrudEventEmitter.getInstance().on('crud:event', (event: IDraxCrudEvent) => {
    RegisterCrudEvent(event).catch(e => console.error('Audit error', e))
})
```

El `catch` importa: sin él, un fallo al auditar puede detener el proceso. Después registrá `AuditRoutes` y `AuditPermissions` en el backend, y `AuditRoutes` de `@drax/audit-vue` con `AuditI18nMessages` en el frontend.

Las pantallas están en `/crud/audit` y, con tablero, en `/crud/audit-ds`.

## Qué no queda registrado

Los eventos salen de los controllers. Por eso, **lo que cambiás llamando a un service desde código no se audita**, salvo que emitas el evento.

Tampoco se registran las lecturas. Los intentos fallidos de login están en [Identity](/modules/identity/).

## Auditar una acción propia

Si tu acción modifica un registro, lo más simple es llamar a `this.onUpdated(request, antes, después)` en el controller, como en [este ejemplo](/modules/crud/backend#una-accion-que-no-es-un-crud).

Para que figure con su propio nombre, emití el evento:

```ts
this.eventEmitter.emitCrudEvent({
    ...this.extractRequestData(request), // usuario, tenant, IP...
    action: 'approved',
    entity: this.entityName,
    resourceId: id,
    preItem,
    postItem,
    timestamp: new Date(),
})
```

Agregá la traducción en `audit.action.approved`.

En un proceso automático no hay usuario, así que indicá uno fijo:

```ts
await RegisterCrudEvent({
    action: 'synced', entity: 'Product', detail: `Se actualizaron ${count} productos`,
    user: {id: 'system', username: 'system', role: {id: 'system', name: 'Sistema'}},
    timestamp: new Date(),
})
```

## Mostrar el historial de un registro

```ts
const {items} = await AuditProvider.instance.paginate({
    page: 1, limit: 20, orderBy: 'createdAt', order: 'desc',
    filters: [
        {field: 'entity', operator: 'eq', value: 'Product'},
        {field: 'resourceId', operator: 'eq', value: productId},
    ],
})
// <audit-view :audit="item" />
```

## Cuidar los datos sensibles

Lo sensible se reconoce **por el nombre del campo**: `password`, `secret`, los que terminan en `token` y similares. Un dato médico o un sueldo se guardan tal cual, y los lee cualquiera que tenga `audit:view`.

Para una entidad delicada, registrá la acción sin los valores:

```ts
CrudEventEmitter.getInstance().on('crud:event', (event: IDraxCrudEvent) => {
    const id = event.resourceId ?? (event.postItem ?? event.preItem)?._id?.toString()
    const data = event.entity === 'MedicalRecord'
        ? {...event, resourceId: id, preItem: null, postItem: null}
        : event
    RegisterCrudEvent(data).catch(e => console.error('Audit error', e))
})
```

## Quién puede verla

`audit:manage` abre las pantallas y `audit:view` permite leer: hacen falta los dos. Una sesión con tenant ve solo lo hecho **desde** ese tenant. Si un superadministrador sin tenant modifica datos de una organización, esa organización no lo ve en su auditoría.

La API es de solo lectura. Nadie puede editar ni borrar auditorías desde ahí.

## Limpiar registros viejos

No se borran solos. Programá tu propia tarea:

```ts
const limit = new Date()
limit.setFullYear(limit.getFullYear() - 2)
await AuditModel.deleteMany({createdAt: {$lt: limit}})
```
