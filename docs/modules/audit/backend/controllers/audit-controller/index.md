# AuditController

## Propósito

`AuditController` adapta `AbstractFastifyController` al dominio de auditoría y deja el recurso en modo solo lectura.

## Base

- hereda de `AbstractFastifyController<IAudit, IAuditBase, IAuditBase>`
- usa `AuditServiceFactory.instance`
- usa `AuditPermissions`
- fija `tenantField = 'tenant.id'`
- fija `userField = 'user'`
- activa `tenantFilter` y `tenantAssert`
- desactiva `userFilter`, `tenantSetter`, `userSetter` y `userAssert`

## Tenant

Una sesión con tenant solo lee auditorías de su tenant, tanto en el listado como por id. Las auditorías sin tenant solo las lee una sesión sin tenant.

## Restricciones

- `create`
- `update`
- `updatePartial`
- `delete`

Todas lanzan `MethodNotAllowedError`, por lo que la auditoría no se modifica desde la API CRUD estándar.
