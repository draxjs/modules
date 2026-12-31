# FileController

## Propósito

`FileController` adapta `AbstractFastifyController` al recurso `File`.

## Configuración

- usa `FileServiceFactory.instance`
- usa `FilePermissions`
- fija `tenantField = 'tenant'`
- fija `userField = 'createdBy.id'`
- activa filtros, setters y asserts de tenant y usuario

## Overrides

- `applyUserFilter()`: sin `file:viewAll`, lista los archivos propios y los que tienen `isPublic: true`, siempre dentro del tenant de la sesión
- `assertUserRead()`: permite leer por id un archivo ajeno con `isPublic: true`; editarlo o borrarlo sigue limitado a su dueño
- `preCreate()`: rechaza una `relativePath` que ya tiene registro
- `preUpdate()` y `preUpdatePartial()`: impiden modificar `relativePath`, `absolutePath`, `filename` y `createdBy`; además setean `updatedBy`
