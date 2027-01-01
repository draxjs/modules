# Media

Media recibe archivos, los guarda en el servidor y los sirve por URL. Además registra quién subió cada uno, cuánto pesa y cuántas veces se descargó.

Lo usás de dos formas: en los formularios, con campos de archivo ya hechos, o desde código, cuando tu aplicación genera un archivo.

## Dos cosas distintas

Media maneja el **archivo físico**, en el disco, y su **registro**, en la base de datos. Conviene tenerlo presente, porque casi todas las dudas vienen de mezclarlos.

| | Archivo físico | Registro |
| --- | --- | --- |
| Dónde está | `<DRAX_FILE_DIR>/<carpeta>/<año>/<mes>/` | Entidad `File` |
| Para qué sirve | Descargarlo | Buscarlo, filtrarlo y administrarlo |
| Service | `MediaService` | `FileServiceFactory.instance` |

Borrar un registro desde la pantalla o con su service borra **también** el archivo.

## Agregar un archivo a una entidad

En el esquema de [Arch](/modules/arch/), elegí el tipo:

- `file` guarda solo la URL. Alcanza para mostrar una imagen o un enlace.
- `fullFile` guarda además el nombre, la ruta, el tamaño y el tipo. Elegilo si después vas a borrar el archivo o mostrar sus datos.

El formulario ya sabe subirlos. Para elegir la carpeta o limitar el tipo, reemplazá el campo con un slot:

```vue
<crud :entity="InvoiceCrud.instance">
  <template #field.attachment="{modelValue, setValue}">
    <media-full-field :model-value="modelValue" @update:model-value="setValue"
      dir="invoices" accept="application/pdf" label="Adjunto" :readonly="false" />
  </template>
</crud>
```

Quien use el formulario necesita el permiso `file:upload`.

## Validar lo que se sube

El endpoint general acepta cualquier tipo de archivo, y `accept` solo filtra en el navegador. Si el tipo importa, hacé tu propio endpoint:

```ts
async attach(request, reply) {
    try {
        request.rbac.assertPermission('invoice:update')
        const data = await request.file(multipartUploadOptions())
        if (data?.mimetype !== 'application/pdf') throw new BadRequestError('Solo PDF')
        const {userId: id, username, tenantId: tenant} = request.rbac
        return await new MediaService().saveFile({
            dir: 'invoices',
            file: {filename: data.filename, fileStream: data.file, mimetype: data.mimetype},
            createdBy: {id, username}, tenant,
        })
    } catch (e) {
        return this.replyError(e, reply)
    }
}
```

No omitas `multipartUploadOptions()`: sin eso, Fastify corta el archivo en 1 MB sin avisar.

## Guardar un archivo desde código

```ts
const saved = await new MediaService().saveFile({
    dir: 'reports',
    file: {filename: 'ventas.csv', fileStream: Readable.from([Buffer.from(csv)]), mimetype: 'text/csv'},
})
saved.url // lista para usar
```

Pasá `createdBy` y `tenant` si alguien tiene que verlo en su listado de archivos.

## Borrar el archivo junto con la entidad

No ocurre solo. Hacelo en el service, en `onDeleted`:

```ts
onDeleted = async (id: string, item?: IInvoice | null) => {
    const path = item?.attachment?.filepath
    const file = path ? await FileServiceFactory.instance.findOneBy('relativePath', path) : null
    if (file) await FileServiceFactory.instance.delete(file._id)
}
```

Tampoco se borra el archivo anterior al **reemplazarlo** en un formulario, ni el que se subió y no se guardó.

## Quién puede ver los archivos

::: danger Las descargas son públicas
Quien tenga la URL puede descargar el archivo, sin iniciar sesión. `isPublic` solo decide si el registro aparece en el **listado** de otros usuarios. Para documentos confidenciales, guardalos fuera de `DRAX_FILE_DIR` y servilos desde un endpoint propio que compruebe permisos.
:::

En el listado, cada usuario ve sus archivos y los marcados como públicos. `file:viewAll`, `file:updateAll` y `file:deleteAll` amplían eso, siempre dentro de su tenant.

## Ponerlo en marcha

El scaffold ya lo incluye. Si lo montás vos:

- Registrá `@fastify/multipart` y `@fastify/static`, y después `MediaRoutes` y `FileRoutes`.
- Guardá `DRAX_FILE_DIR` en un volumen persistente e incluilo en los backups.
- Definí `DRAX_BASE_URL` antes de empezar. Las URL se guardan completas: si cambia el dominio, las anteriores siguen apuntando al viejo.
- El tamaño máximo es 5 MB. Cambialo con `DRAX_MAX_UPLOAD_SIZE`, en bytes.

La pantalla de administración está en `/crud/file` y pide `file:manage`.

## Lo que no hace

No usa almacenamiento externo como S3, no genera miniaturas, no analiza virus ni borra archivos vencidos.
