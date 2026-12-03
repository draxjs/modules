# DynamicEntity

Estado · primera entrega implementada. Ver el [plan, arranque y aceptación](dynamic-entity-implementation.md).

## Resultado esperado

Un superadministrador configura una entidad desde la web, define sus atributos y elige la colección MongoDB que guardará sus registros. Al publicarla, quedan disponibles el CRUD web y la API por identificador, sin generar código ni reiniciar la aplicación. Los registros llevan un `tenant` y se operan en el contexto activo de Identity.

El configurador edita **definiciones** (`DynamicEntity`). La pantalla de registros opera sobre **instancias de una definición** (`DynamicEntityRecord`). La definición describe el esquema y la presentación. Los registros se guardan en la colección asignada a esa definición.

La implementación pertenece a `packages/dynamic`. Zuite se usa para montar y probar el módulo mediante registros de rutas, permisos, menú e i18n. Los cambios de integración en Zuite se limitan a esos puntos. Cualquier cambio a Crud requiere autorización explícita previa. Identity se consume por sus interfaces existentes.

## Estado previo a la implementación

| Área | Hallazgo |
| --- | --- |
| Definiciones | `DynamicForm` persiste `identifier` y `fields` en la colección `DynamicForm`. Su servicio y controlador delegan en Crud y ya hay una pantalla de administración, pero falta asociar una colección de registros y resolverla al recibir una solicitud. |
| Contrato de campos | El enum del modelo Mongoose y el enum de Zod discrepan para `object` y `array.object`. Los valores por defecto se representan como texto. El proveedor web toma sus tipos de `crud-share` y el backend mantiene otra definición de esos tipos. |
| API y web | El API actual sólo gestiona definiciones en `/api/dynamicform`. La pantalla en `/crud/dynamicform` muestra importación y exportación, aunque esas rutas no existen para definiciones. |
| MultiTenant | `DynamicFormController` tiene los controles de tenant desactivados. Crud ofrece filtrado, asignación y aserciones para el patrón de Identity. Su acción base `findByIds` no aplica el filtro de tenant y el repositorio base actualiza y borra por `_id`. Dynamic debe asegurar el alcance en sus consultas. |
| Zuite | Fastify y Yoga registran las rutas actuales. El inicializador registra `DynamicFormPermissions` y el router monta `DynamicFormCrudRoute`. Falta el punto de acceso en el menú y el registro de los mensajes del módulo. |

Referencias del repositorio: [DynamicEntityModel](../dynamic-back/src/models/DynamicEntityModel.ts), [DynamicEntitySchema](../dynamic-back/src/schemas/DynamicEntitySchema.ts), [DynamicEntityRoutes](../dynamic-back/src/routes/DynamicEntityRoutes.ts), [DynamicEntityCrud](../dynamic-vue/src/cruds/DynamicEntityCrud.ts), [AbstractFastifyController](../../crud/crud-back/src/controllers/AbstractFastifyController.ts), [AbstractMongoRepository](../../crud/crud-back/src/repository/AbstractMongoRepository.ts), [CrudSchemaBuilder](../../crud/crud-back/src/builders/CrudSchemaBuilder.ts), [Rbac](../../identity/identity-back/src/rbac/Rbac.ts).

## Configurador de entidades

Ruta web propuesta `/crud/dynamic-entity`. API administrativa propuesta `/api/dynamic-entities`. El configurador reutiliza `Crud.vue` y permite crear, listar, consultar y editar definiciones, publicarlas, archivarlas y eliminar borradores. Publicar y archivar son acciones explícitas, disponibles desde la fila o el detalle.

| Propiedad | Contrato propuesto |
| --- | --- |
| `identifier` | Clave única por tenant o en el ámbito global para API y web, en minúsculas con guiones, por ejemplo `ordenes-internas`. Se fija al publicar. |
| `label` | Nombre visible. Los campos tienen sus propias etiquetas y respetan el orden definido. |
| `collection` | Nombre físico con el prefijo reservado `dynamic_`. La web muestra el prefijo de ámbito y permite ingresar el sufijo, por ejemplo `ordenes_internas`. La API recibe el sufijo y guarda, por ejemplo, `dynamic_tenant_norte_ordenes_internas` o `dynamic_global_ordenes_internas`. La pertenencia se valida al publicar y el nombre queda fijo desde entonces. |
| `fields` | Lista ordenada de atributos. Cada uno declara nombre, etiqueta, tipo, obligatoriedad y, cuando aplica, valor por defecto, opciones y restricciones. Los valores por defecto conservan su tipo. |
| Presentación y consultas | Cada campo declara si aparece como columna y si admite búsqueda, filtro, orden o agrupación. El catálogo de tipos determina qué combinaciones son válidas. |
| `status` | `draft`, `published` o `archived`. El API de registros sólo resuelve definiciones publicadas. Archivar conserva datos y reserva la colección. |
| `tenant` | ObjectId opcional con referencia a `Tenant`. Una sesión sin tenant con `tenant:manage` puede asignarlo, cambiarlo o quitarlo. |
| Sistema | `_id`, `createdAt` y `updatedAt` se generan en el servidor. Cada registro además incorpora `tenant` como campo reservado. |

Una definición asignada sólo está disponible en el catálogo y CRUD de registros de su tenant. Una definición sin tenant queda compartida. En ambos casos, los registros están aislados por el tenant activo.

El servidor valida nombres de colección, identificadores, claves, duplicados y opciones. La asignación es exclusiva por definición, respaldada por un índice único. Una colección existente ajena al registro de Dynamic, incluso vacía, produce conflicto. La publicación inicializa la colección y sus índices antes de exponerla. La reserva y el estado permiten reintentar una publicación interrumpida sobre la misma definición sin reasignar la colección a otra. Archivar conserva los documentos y no permite reutilizar su nombre. La reactivación usa la misma definición y colección.

Después de publicar, la primera entrega permite ajustar etiquetas, presentación y añadir campos opcionales sin reescribir datos. Cambiar el identificador, la colección, el nombre o tipo de un campo, eliminarlo o endurecer sus restricciones requiere una migración posterior. Las definiciones que ya se publicaron se archivan en lugar de eliminarse.

### Tipos propuestos

| Entrega | Tipos configurables |
| --- | --- |
| Inicial | `string`, `longString`, `number`, `boolean`, `date`, `datetime`, `enum`, `array.string`, `array.number`, `array.enum`, `object` y `array.object` con subcampos declarados. |
| A revisar para una ampliación | `ref` y `array.ref` requieren definir destinos y comprobar su alcance por tenant. Archivos requieren integración con Media y reglas de acceso. `password` requiere un contrato de almacenamiento y exclusión de lecturas y exportaciones. |

En la primera entrega, las reglas configurables son declarativas y tipadas, por ejemplo longitudes, rangos y conjunto de valores. El campo heredado `validationRegex` se identifica en la migración para revisión. La definición rechaza tipos y opciones incompatibles antes de publicarse. Los mismos atributos alimentan el esquema de registros, el modelo de persistencia y los campos de UI. Para consultas, el backend valida rutas de campo y operadores según los tipos declarados y permite agrupación y orden para los tipos en los que esas operaciones tienen un significado definido.

## Acceso y MultiTenant

- **Configuración.** Todas las rutas administrativas requieren `dynamicentity:manage` en backend y frontend. Zuite registra el permiso en Identity y lo asigna al superadministrador. Para este configurador, los cinco permisos que recibe `EntityCrud` se pueden mapear al mismo permiso de administración, porque Crud e Identity comprueban permisos literales. Una sesión con tenant activo administra las definiciones de ese tenant y lo asigna automáticamente en el alta. Una sesión sin tenant activo puede administrar todas las definiciones y, si tiene `tenant:manage`, puede seleccionar un tenant al crear o editar, o dejar la definición compartida.
- **Operaciones de registros.** Se proponen permisos estáticos `dynamicentityrecord:view`, `create`, `update` y `delete` con el mismo prefijo, registrados en Identity. Se aplican a todas las entidades publicadas del tenant activo. Lecturas, metadatos, agrupación y exportación requieren `view`. Importar requiere `create`. Configurar una entidad no concede acceso a sus datos.
- **Contexto de registros.** El origen es `request.rbac.tenantId`. Una sesión sin tenant sólo opera sobre definiciones compartidas y registros con `tenant: null`. Una sesión con tenant sólo opera sobre sus propios registros.
- **Persistencia.** `tenant` es un ObjectId con referencia al modelo `Tenant` o `null`, indexado y controlado por el servidor. En altas e importaciones se toma de la sesión. PUT y PATCH conservan el tenant del registro. El campo puede mostrarse como dato de sólo lectura. Si se muestra un tenant populado, el esquema de salida expone sólo ID y nombre.
- **Aislamiento.** El repositorio de registros impone el tenant activo en la consulta de cada operación, incluidas búsquedas por IDs, conteos, agregaciones, cursores, actualizaciones y borrados. El alcance se combina con los filtros del usuario mediante AND. Una búsqueda individual de un registro fuera de alcance responde igual que un ID inexistente. Una búsqueda por varios IDs devuelve sólo coincidencias visibles y responde `404` si no hay ninguna.
- **Archivos generados.** Descargas de exportaciones e informes de importación deben conservar el permiso correspondiente y el alcance de entidad y tenant. La ruta genérica de descarga de Media no realiza esa comprobación. Dynamic conserva los contratos de respuesta CSV/JSON de Crud, publica los archivos mediante su propia ruta protegida y adapta los enlaces web para usar el cliente autenticado. Se reutilizan los procesadores existentes de Crud cuando admiten ese manejo. [MediaController](../../media/media-back/src/controllers/MediaController.ts), [CrudExportList](../../crud/crud-vue/src/components/CrudExportList.vue).

## API de registros

Base propuesta `/api/dynamic-entities/:tenantSlug/:identifier/records`. `:id` y `:ids` corresponden a documentos de esa colección. Se mantienen la envoltura paginada, parámetros, filtros `IDraxFieldFilter`, formatos y respuestas del CRUD estándar donde son aplicables. La ruta administrativa se registra por separado de este conjunto.

| Método | Sufijo | Acción |
| --- | --- | --- |
| GET | raíz | Paginación, orden, búsqueda y filtros |
| POST | raíz | Creación validada |
| GET | `/:id` | Lectura por ID |
| PUT | `/:id` | Edición de formulario completo |
| PATCH | `/:id` | Edición parcial sin aplicar valores por defecto a campos omitidos |
| DELETE | `/:id` | Eliminación |
| GET | `/ids/:ids` | Lectura por IDs separados por coma |
| GET | `/find` | Lista no paginada con filtros, orden y límite |
| GET | `/find-one` | Primer resultado según búsqueda y filtros |
| GET | `/find-by/:field/:value` | Lista por campo y valor |
| GET | `/find-one-by/:field/:value` | Primer resultado por campo y valor |
| GET | `/search` | Búsqueda de texto en campos habilitados |
| GET | `/all` | Lista completa del tenant activo. Es una acción usada por controladores especializados en Drax y requiere implementación local. |
| GET | `/group-by` | Agrupación por campos y por intervalos de fecha admitidos por Crud |
| GET | `/export` | Exportación CSV/JSON con los filtros y las columnas solicitadas |
| POST | `/import` | Importación CSV/JSON, validación por fila y reporte de éxitos y errores |
| GET | `/files/:fileId` | Descarga autenticada de un archivo generado por Dynamic |

`GET /api/dynamic-entities/:tenantSlug/:identifier/metadata` entrega la proyección de una definición publicada para el CRUD web. Incluye campos, etiquetas, columnas, opciones, capacidades y permisos aplicables. La colección física y el estado del configurador se gestionan en la API administrativa. `GET /api/dynamic-entities/catalog` permite descubrir entidades publicadas para abrir el CRUD de registros desde Zuite. Ambos usan el mismo contexto y permiso de lectura que el CRUD de registros.

Fastify registra las rutas una sola vez. El OpenAPI de las rutas dinámicas documenta parámetros, consultas, formatos y envolturas con un objeto de datos genérico. En ejecución el servicio resuelve la definición activa y valida el contenido concreto con Zod. Así una entidad nueva está disponible sin modificar el router ni perder atributos al serializar la respuesta. Los errores conservan el formato de Drax. Identificador desconocido o no publicado devuelve `404` para usuarios con permiso. Una definición inválida devuelve validación de campos y una asignación incompatible devuelve conflicto.

## Arquitectura de implementación

| Paquete | Responsabilidad |
| --- | --- |
| `dynamic-back` | Mantiene las capas `interfaces/`, `schemas/`, `models/`, `repository/mongo/`, `services/`, `factory/services/`, `controllers/`, `routes/` y `permissions/`. `DynamicEntity` usa el CRUD estático para definiciones. Las capas `DynamicEntityRecord` reciben la configuración resuelta en ejecución. |
| `dynamic-front` | Proveedores REST para configurador y registros, con `AbstractCrudRestProvider` y una instancia de proveedor por identificador para los registros. Expone el contrato de metadatos y los métodos adicionales que use el módulo. |
| `dynamic-vue` | `cruds/`, `pages/crud/`, `routes/` e `i18n/`. Configurador con `EntityCrud`. Adaptador `DynamicEntityRecordCrud` que genera `fields`, `headers`, `filters`, `rules` y capacidades a partir de los metadatos, y monta el `Crud.vue` estándar. |

Los contratos de definición, registros y metadatos se comparten dentro de Dynamic. Se propone un `dynamic-share` pequeño para los tipos comunes a Node y Vue, siguiendo la convención de los módulos publicados de Drax. El esquema Zod de configuración valida la definición. Una sola tabla de tipos dentro de Dynamic gobierna cómo se validan los valores, cómo se traducen a Mongoose y qué operaciones admite cada tipo. Se corrigen las dependencias directas y las exportaciones de los paquetes afectados según los imports reales.

El controlador de rutas de registros resuelve la entidad por su servicio de definiciones y delega en un controlador y servicio configurados para esa entidad y el tenant de la solicitud. Se reutilizan `AbstractFastifyController`, `AbstractService`, `AbstractMongoRepository` y `CrudSchemaBuilder` donde el contrato coincide. Las diferencias quedan en Dynamic, en especial operaciones por ID con alcance, validación de PUT/PATCH, construcción de consultas y entrega de archivos. PUT valida los campos obligatorios de la representación editable y conserva los campos opcionales omitidos según el comportamiento de actualización de Drax. PATCH valida y persiste sólo los valores presentes. El repositorio realiza todas las operaciones de MongoDB. Los modelos dinámicos se identifican por definición y versión efectiva de esquema, con reutilización por conexión y sin estado de tenant en modelos compartidos. La definición activa se consulta en cada solicitud para que publicar, editar o archivar surta efecto también entre procesos.

La ruta web de registros es `/crud/dynamic-entity/:tenantSlug/:identifier`. Al cambiar el identificador o el tenant activo de Identity, la página recupera metadatos y monta el CRUD en ese contexto. La instancia, los filtros y el estado visible de registros o descargas se mantienen separados por entidad y tenant. Se usan slots de Crud para acciones del configurador y enlaces de descarga cuando haga falta. Una definición publicada debe poder abrirse tanto desde su fila en el configurador como desde el catálogo. Las etiquetas configuradas se muestran tal como fueron ingresadas y los textos fijos del módulo pasan por i18n.

## Renombre y transición de datos

- Renombrar a `DynamicEntity` los archivos, clases, tipos, proveedores, traducciones, permisos y exportaciones de Dynamic. El modelo administrativo nuevo usa la colección `DynamicEntity`. Retirar del código de Dynamic la dependencia sobre los tipos de `DynamicForm` exportados por `crud-share`.
- Si hay datos en `DynamicForm`, ofrecer una migración explícita e idempotente en Dynamic que copie definiciones como borradores, conserve identificador e ID cuando sean válidos, y reporte incompatibilidades y claves duplicadas. Las colecciones de registros se siguen asignando al publicar. El nombre legado se reserva durante la transición para preservar el origen de los datos.
- Propuesta de transición para esta entrega, dado que el módulo está inconcluso. Actualizar los imports de Zuite y usar las rutas y permisos nuevos. Confirmar durante la revisión si algún consumidor necesita aliases temporales o mapeo de permisos existentes.

## Montaje y aceptación en Zuite

1. Registrar rutas de definiciones y registros en las fábricas Fastify y Yoga que ya montan Dynamic. Registrar los permisos en `InitializePermissions`, asignarlos a los roles de prueba y montar rutas, menú e i18n en Zuite Front. Los cambios de integración siguen los puntos que ya usa Zuite. [FastifyServerFactory](../../zuite/zuite-back/src/factories/FastifyServerFactory.ts), [InitializePermissions](../../zuite/zuite-back/src/setup/InitializePermissions.ts), [router/routes](../../zuite/zuite-front/src/router/routes.ts), [I18nMessages](../../zuite/zuite-front/src/i18n/I18nMessages.ts).
2. Levantar Zuite con `DRAX_DB_ENGINE=mongo` y una base MongoDB de prueba. Las entradas del workspace son `npm run back --workspace @drax/zuite-back` y `npm run front --workspace @drax/zuite-front`. Para la entrega de implementación, documentar el arranque verificado, URLs locales y pasos para preparar usuarios y tenants.
3. Como superadministrador, configurar `ordenes-internas` en `dynamic_global_ordenes_internas`, con nombre obligatorio, monto numérico, estado enum, fecha y etiquetas. Publicarla desde la web y abrir el CRUD. Verificar una segunda entidad con otro esquema y colección para comprobar que el cambio de URL actualiza la UI y sus operaciones.
4. Con usuarios de dos tenants, crear, leer, editar por PUT y PATCH, listar, filtrar y borrar. Cubrir lectura individual y por varios IDs, `find*`, `search`, `all`, `group-by`, importaciones y exportaciones CSV/JSON. Verificar en MongoDB la colección efectiva, los tipos, los índices y el tenant asignado por Identity.
5. Verificar que un usuario sin permiso de administración no pueda editar definiciones y que cada operación respete su permiso de datos. Verificar que cada tenant sólo vea sus registros y descargas, que un administrador pueda cambiar de tenant mediante Identity y que la UI recargue datos al cambiar. Verificar que una sesión sin tenant sólo acceda a entidades compartidas y registros sin tenant.
6. Verificar rechazo de nombres duplicados, colecciones ocupadas y esquemas inválidos. Probar el reintento de publicación, el ajuste compatible de la definición, el archivo, la reactivación y la migración de una definición anterior. Validar los paquetes de Dynamic y el flujo montado en Zuite antes de entregarlo para pruebas humanas.

## Decisiones para revisar

1. **Alcance de definiciones y tenant activo.** El catálogo admite definiciones compartidas y definiciones privadas por tenant. Las entidades compartidas admiten sesiones sin tenant y aíslan sus registros con `tenant: null`.
2. **Permisos de datos.** La propuesta usa permisos por operación comunes al catálogo. Confirmar si el superadministrador también debe asignar acceso a cada entidad y rol desde el configurador.
3. **Colecciones y evolución.** Confirmar el prefijo reservado, la creación de colecciones administradas por Dynamic y las reglas de edición después de publicar. Si hay que incorporar colecciones existentes, acordar un procedimiento explícito de adopción y verificación de datos.
4. **Tipos y compatibilidad.** Confirmar los tipos de lanzamiento y si existen definiciones, consumidores de las rutas antiguas, permisos o reglas de validación que haya que migrar.
