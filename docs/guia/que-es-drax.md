# Qué es Drax

Drax es un framework para construir **aplicaciones de gestión**: sistemas internos, paneles de administración, backoffices y productos con usuarios, roles y datos que alguien carga, consulta y exporta.

Casi todas esas aplicaciones repiten el mismo trabajo. Hay que armar el login, los permisos, un listado con filtros por cada tabla, el formulario, la API, la subida de archivos y el registro de cambios. Drax trae eso resuelto en módulos que ya se entienden entre sí, para que escribas solo lo propio de tu negocio.

## La idea central

Todo gira alrededor de la **entidad**: un producto, una factura, un cliente. La describís una vez, en un esquema:

```ts
const schema: IEntitySchema = {
    module: 'inventory',
    name: 'Product',
    apiBasePath: 'products',
    schema: {
        name: {type: 'string', required: true, unique: true, index: true, search: true, header: true},
        price: {type: 'number', unique: false, index: false, header: true},
    },
}
```

A partir de ese esquema, Drax genera la validación, el modelo de datos, la API REST documentada, los permisos, la pantalla y las traducciones. El código generado es tuyo: queda en tu proyecto y lo cambiás cuando hace falta.

![Formulario de edición generado a partir de la definición de una entidad](/img/crud-formulario.png)

## Con qué está hecho

| Parte | Tecnología |
| --- | --- |
| Backend | Node.js, Fastify y Zod, en TypeScript |
| Base de datos | MongoDB o SQLite |
| Frontend | Vue 3 y Vuetify |
| API | REST, con documentación Swagger. GraphQL cubre una parte de Identity y LDAP |

::: info
MongoDB es la opción con cobertura completa. [Dynamic](/modules/dynamic/) y el backup de base de [Recovery](/modules/recovery/) funcionan solo con MongoDB.
:::

## Cuándo conviene

Conviene si tu aplicación tiene varias entidades, usuarios con distintos permisos y pantallas de administración, sobre todo si además necesita separar los datos de varios clientes.

No es la mejor elección para un sitio de contenido, una API sin pantallas ni usuarios, o una interfaz que se parezca poco a listados, formularios y tableros. Ahí vas a usar una parte pequeña de lo que ofrece.

## Los módulos

<MapaModulos />

## Por dónde seguir

1. [Primeros pasos](./primeros-pasos): tener una aplicación andando en tu máquina.
2. [Tu primera entidad](./primera-entidad): crear una entidad y verla en pantalla.
3. [Cómo funciona](./como-funciona): qué pasa entre un clic y la base de datos.
