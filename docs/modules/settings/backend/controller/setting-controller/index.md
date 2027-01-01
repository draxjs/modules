# SettingController

## Propósito

`SettingController` expone la API del módulo settings sin usar el controlador CRUD genérico.

## Endpoints lógicos

- `fetchAll()`: devuelve settings visibles según auth y permisos
- `fetchGrouped()`: agrupa settings por categoría y exige `setting:manage`
- `findByKey()`: devuelve una variable por clave validando visibilidad
- `updateValue()`: actualiza solo el valor y exige `setting:update`; responde 404 si el id no existe y 400 si es inválido

## Auditoría

`updateValue()` emite `crud:event` con el valor anterior y el nuevo. En los tipos `password` y `secret` el evento solo indica si cambió, sin el valor.

## Reglas de visibilidad

- usuarios anónimos solo ven settings `public` sin `permission`
- usuarios autenticados ven settings sin permiso o con un permiso que ya posean
- un `password` o `secret` sin `permission` exige `setting:sensitive`, salvo que tenga `public: true`
- sin acceso responde 401 si no hay sesión y 403 si falta el permiso
