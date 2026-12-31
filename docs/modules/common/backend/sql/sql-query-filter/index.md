# SqlQueryFilter

## Propósito

`SqlQueryFilter` convierte `IQueryFilter[]` en cláusulas `WHERE` parametrizadas.

## Qué devuelve

Un objeto con `where` y `params`, listo para integrarse con consultas SQL preparadas.

## Campos y valores

- un nombre de campo inválido lanza `BadRequestError`
- los campos anidados, como `createdBy.id`, se leen con `json_extract`
- los booleanos se comparan como `1` y `0`
