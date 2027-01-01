# AuditDashboard

## Propósito

`createAuditDashboard(t)` recibe la función de traducción y devuelve la configuración de un `IDashboardBase` para explorar auditoría por agrupaciones.

## Cards incluidas

- `audit.card.userEntityAction`: tabla agrupada por `user`, `entity` y `action`
- `audit.card.user`: pie chart agrupado por `user`
- `audit.card.entity`: pie chart agrupado por `entity`
- `audit.card.action`: pie chart agrupado por `action`

## Detalles

- usa `AuditCrud.instance` como `entityInstance`
- fija `identifier = 'audit'`
- deja `filters` como arreglo inyectable desde el componente
