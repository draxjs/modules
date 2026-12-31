# SettingService

## Propósito

`SettingService` extiende `AbstractService` y agrega operaciones específicas del dominio settings.

## Qué hace

- `cache()` y `cacheValue()` con `DraxCache`
- `findByKey()`
- `fetchAll()`
- `fetchGrouped()` por categoría
- `updateValue()` validando `regex`, elemento por elemento en las listas; lanza `NotFoundError` si el id no existe
- `create()`, `update()` y `createOrUpdate()` con validación Zod
- toda escritura limpia la cache del setting modificado
