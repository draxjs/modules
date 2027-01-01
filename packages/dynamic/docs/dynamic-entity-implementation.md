# DynamicEntity en Zuite

## Plan de implementación

1. Compartir los tipos de configuración y valores. Validar las definiciones y sus cambios compatibles con Zod, y registrar la colección y su propietario durante la publicación.
2. Resolver la definición publicada por solicitud. Construir su esquema Mongoose y limitar cada operación, incluidas las descargas, al tenant de Identity.
3. Montar el configurador, el catálogo y el CRUD de registros en Vue. Registrar rutas, permisos, menú e i18n en Zuite.
4. Verificar el ciclo de vida, la migración explícita y el aislamiento con MongoDB, la API de Zuite y el navegador.

## Arranque local

Con las dependencias del workspace instaladas y compiladas con el setup de Drax, verificar que exista `packages/zuite/zuite-back/.env` con la configuración local de Identity. Usar una base MongoDB de prueba dedicada. La agrupación por fecha usa `$dateTrunc` de MongoDB 5.0 o posterior.

```sh
npm run tsc --workspace @drax/dynamic-share
npm run tsc --workspace @drax/dynamic-back
DRAX_DB_ENGINE=mongo DRAX_MONGO_URI=mongodb://127.0.0.1:27017/drax_dynamic_test \
  npm run back --workspace @drax/zuite-back
```

En otra terminal:

```sh
npm run front --workspace @drax/zuite-front
```

- Configurador en [localhost:3000/crud/dynamic-entity](http://localhost:3000/crud/dynamic-entity).
- Catálogo en [localhost:3000/dynamic-entities](http://localhost:3000/dynamic-entities).
- Swagger en [localhost:8082/api/docs](http://localhost:8082/api/docs).
- Registros de ejemplo en [localhost:3000/crud/dynamic-entity/global/ordenes-internas](http://localhost:3000/crud/dynamic-entity/global/ordenes-internas).

## Escenario de aceptación

1. Iniciar sesión con el usuario de prueba del rol `Admin`. Desde **Tenant** y **Users**, crear dos tenants y un usuario con rol `Operator` en cada uno. El setup de Zuite asigna al rol `Admin` los permisos registrados y al rol `Operator` los cuatro permisos de registros.
2. Desde **Configurador de entidades**, crear `ordenes-internas` con la etiqueta **Órdenes internas**. El campo obligatorio de colección sugiere `ordenes_internas` a partir del identificador y admite un sufijo personalizado. Agregar nombre obligatorio, monto numérico con valor por defecto `0`, estado enum con las opciones `pendiente` y `cerrada`, fecha y etiquetas de tipo `array.string`. Activar las capacidades que se quieran probar para cada campo. Guardar el borrador y pulsar **Publicar**.
3. Seleccionar el primer tenant en Identity y abrir los registros desde la fila o el catálogo. Crear un registro, filtrar, agrupar y exportar. Cambiar de tenant y verificar que la pantalla cargue el otro conjunto de registros. Repetir con una segunda entidad que use otro esquema y colección. Asignarla al primer tenant al crearla y comprobar que desaparece del catálogo y que su API devuelve `404` al cambiar al segundo.
4. Iniciar sesión como cada operador. Comprobar que el catálogo está disponible, que el configurador requiere `dynamicentity:manage` y que el enlace de un archivo generado para un tenant devuelve `404` al otro. Desde una sesión sin tenant activo, verificar que el catálogo sólo muestre entidades compartidas y que sus registros con `tenant: null` queden aislados de los demás tenants.
5. Archivar la definición y verificar que el catálogo deja de incluirla. Reactivarla para comprobar que vuelven a estar disponibles sus registros.

La verificación se realizó en Zuite con una base temporal. La prueba de navegador cubrió publicación, creación de registros, catálogo y cambio de entidad y tenant. La prueba HTTP cubrió también PUT, PATCH, consultas, agrupación, importación y exportación CSV/JSON.

Para ejecutar la suite de endpoints con Fastify y MongoDB, indicar un servidor local que permita crear una base temporal. La suite genera el nombre de la base y la elimina al terminar.

```sh
DYNAMIC_TEST_MONGO_URI=mongodb://127.0.0.1:27017 npm test --workspace @drax/dynamic-back
```

## Migración explícita

Ejecutar desde la raíz del workspace con las dependencias de backend compiladas y `DRAX_MONGO_URI` apuntando a la base que contiene `DynamicForm`.

```sh
node --input-type=module <<'JS'
import {mongoose} from '@drax/common-back';
import {migrateDynamicForms} from '@drax/dynamic-back';

await mongoose.connect(process.env.DRAX_MONGO_URI);
try {
    console.log(JSON.stringify(await migrateDynamicForms(), null, 2));
} finally {
    await mongoose.disconnect();
}
JS
```

La migración conserva la colección de origen. Copia definiciones compatibles con su ID e identificador como borradores y deja sin asignar la colección de registros. Emite `review` para las definiciones con tipos, valores, identificadores o reglas heredadas que requieren revisión, y `already-copied` para las copias registradas previamente.

## Decisiones de la primera entrega

- El catálogo muestra las definiciones publicadas del tenant activo y las compartidas. Al crear una definición desde un tenant, Identity lo asigna automáticamente. Desde una sesión sin tenant, quien tenga `tenant:manage` puede asignarlo al crear o editar. Los permisos de registros se aplican por operación en el contexto de la sesión. Cambiar el tenant de una definición modifica dónde está disponible, y los registros siguen asociados a su contexto original. En colecciones publicadas con el validador anterior, la primera alta o importación sin tenant actualiza el validador mediante `collMod`. La cuenta de MongoDB necesita permiso para esa operación. Zuite usa las rutas y permisos nuevos. La transición de datos se hace mediante la migración explícita.
- Las colecciones `dynamic_*` quedan reservadas a su definición. La marca de propiedad se escribe al crear la colección. Si la publicación se interrumpe, se puede pulsar **Publicar** otra vez para completar los índices y habilitar los registros.
- Los archivos generados se guardan en GridFS. Cada descarga valida entidad, tenant y permiso de exportación o importación según el archivo solicitado. Los archivos vencen a las 24 horas y se eliminan al borrar todos los registros del tenant. La importación acepta archivos de hasta `DRAX_MAX_UPLOAD_SIZE` bytes, o 10 MB si la variable no está definida.
- La agrupación sigue el contrato de Crud para campos numéricos, que se suman por grupo. Los subcampos de objetos simples admiten rutas con punto. Los subcampos de arreglos de objetos se validan como parte de cada elemento, y el arreglo se presenta como una unidad.

## Índices y campos únicos

Activá **Indexar** en el borrador para crear un índice compuesto por tenant y campo al publicar. Los campos escalares, los arreglos de valores y los subcampos de objetos simples admiten esta opción. **Único** ya crea el índice correspondiente, aunque **Indexar** también esté activado. Una entidad admite hasta 62 campos indexados o únicos. Cambiar los índices después de publicar requiere una migración.

Activá **Único** en un campo escalar del borrador. La publicación crea un índice único por campo y tenant. Los registros con `tenant: null` forman su propio grupo. Los campos opcionales admiten varios registros que omitan el valor o envíen `null`. En un alta, omitir un campo aplica su valor por defecto si está configurado. Enviar `null` guarda ese valor. Los valores enviados se comparan según su tipo y las reglas de comparación de MongoDB de la colección.

Un valor duplicado en POST, PUT o PATCH devuelve `422` con el campo en `inputErrors`. La web muestra el campo y las importaciones CSV y JSON registran el duplicado por fila. Los campos escalares de objetos simples también admiten la regla. Cambiar la unicidad después de publicar requiere una migración.

## Fechas y horarios

Elegí `date` para una fecha de calendario o `datetime` para una fecha con hora. El formato de cada campo se usa en la grilla y el detalle web, en las respuestas de registros de la API y en las exportaciones. La hora se presenta en UTC.

| Formato | `date` | `datetime` |
| --- | --- | --- |
| ISO 8601 | `2026-12-03` | `2026-12-03T08:30:20.000Z` |
| Día/mes/año | `03/12/2026` | `03/12/2026 08:30:20` |
| Mes/día/año | `12/03/2026` | `12/03/2026 08:30:20` |
| Año/mes/día | `2026/12/03` | `2026/12/03 08:30:20` |

Las escrituras y las importaciones aceptan ISO 8601 y el formato configurado. Un `datetime` requiere hora. MongoDB conserva los valores como fechas BSON, por lo que el orden sigue siendo cronológico. Después de publicar, el formato se puede editar mientras la entidad no tenga registros o esté archivada. Con registros y publicada, el cambio devuelve `409`. Los campos `date` previos sin formato configurado siguen usando el timestamp ISO completo hasta que se seleccione un formato.


## Permisos de las definiciones

En los roles que antes tenían sólo `dynamicentity:manage`, agregá `dynamicentity:view` para listar las definiciones y los permisos correspondientes a las acciones habilitadas. Zuite registra todos los permisos de `DynamicEntityPermissions` en Identity.

| Acción | Permiso |
| --- | --- |
| Abrir el configurador | `dynamicentity:manage` |
| Consultar definiciones | `dynamicentity:view` |
| Crear una definición | `dynamicentity:create` |
| Crear sin tenant | `dynamicentity:create` y `dynamicentity:createGlobal` |
| Editar, publicar o archivar | `dynamicentity:update` |
| Eliminar un borrador | `dynamicentity:delete` |

Con un tenant activo, el backend lo asigna automáticamente al crear. Sin tenant activo, asignar o cambiar el tenant requiere también `tenant:manage`. Para quitar un tenant asignado se requiere además `dynamicentity:createGlobal`.

Si el rol carece de `dynamicentity:createGlobal` e intenta crear sin tenant o quitar el tenant asignado, la API responde con HTTP 422 y `validation.required` en el campo `tenant`. Editar una definición que ya era global sin cambiar su alcance no requiere ese permiso.

## Identificadores por tenant

Dos tenants pueden usar el mismo identificador y sufijo de colección. La API de definiciones recibe el sufijo en `collection`. Por ejemplo, para `libros` y el tenant **Compañía Norte**, el backend genera `dynamic_compania_norte_libros` y la API de registros queda en `/api/dynamic-entities/compania-norte/libros/records`. Para una definición compartida se usa `global` como ámbito.

El ámbito se reserva por tenant para que un cambio de nombre en Identity conserve las URLs. Si la normalización produce una colisión o coincide con `global`, el servidor agrega un sufijo estable. Al reasignar una entidad publicada, su URL cambia al nuevo ámbito y la colección física conserva el nombre reservado al publicar. Los registros conservan su tenant original.
