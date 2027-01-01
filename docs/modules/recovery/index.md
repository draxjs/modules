# Recovery

Recovery hace y restaura copias de la base MongoDB y de los archivos subidos, desde una pantalla y sin entrar al servidor.

Sirve antes de un cambio riesgoso, ante una pérdida de datos o para copiar un entorno a otro.

![Pantalla de backup y restauración, con pestañas para archivos y MongoDB](/img/recovery.png)

## Dos copias separadas

| | Base de datos | Archivos |
| --- | --- | --- |
| Qué copia | Las colecciones de MongoDB | La carpeta `DRAX_FILE_DIR` |
| Formato | `.archive.gz` | `.tar.gz` |
| Carpeta en el servidor | `recovery-dumps/` | `recovery-file-backups/` |

La base guarda las rutas de los archivos. Si querés recuperar un sistema completo, **necesitás las dos**.

## Ponerlo en marcha

El servidor tiene que tener instalados `mongodump`, `mongorestore` y `tar`. Después:

```bash
RECOVERY_ENABLED=true
RECOVERY_NAME=mi-app
RECOVERY_MASTER_PASSWORD=una-clave-larga-y-unica
DRAX_FILE_DIR=uploads
```

- En el backend, registrá `RecoveryPermissions`, `@fastify/multipart` y `RecoveryFastifyRoutes`.
- En el frontend, `RecoveryRoutes` y `RecoveryI18nMessages`. La pantalla queda en `/recovery`.

Cada operación pide su permiso y, además, la contraseña maestra. Sin `RECOVERY_ENABLED`, el módulo responde 403: dejalo apagado cuando no lo uses.

## Antes de restaurar

::: danger No se puede deshacer
Restaurar la base **reemplaza** las colecciones incluidas en la copia. Si falla a mitad de camino, no se revierte. Hacé antes una copia del estado actual y descargala.
:::

- **Cada backup borra los anteriores** del mismo tipo que queden en el servidor. Descargalos siempre.
- No renombres los archivos. El nombre debe empezar con `RECOVERY_NAME`, para no mezclar proyectos.
- La opción de limpiar el directorio borra todos los archivos actuales antes de restaurar.

## Programar backups

El módulo no los programa. Hacelo desde tu propia tarea y copiá el resultado afuera enseguida:

```ts
const password = process.env.RECOVERY_MASTER_PASSWORD ?? ''
const dump = await new MongoRecoveryService().dump(password)
const files = await new FileRecoveryService().backup(password)

for (const {archivePath, filename} of [dump, files]) {
    await copyFile(archivePath, join('/mnt/backups', filename))
}
```

La tarea tiene que correr con las mismas variables y la misma carpeta de inicio que el backend.

## Copiar un entorno a otro

1. Usá el mismo `RECOVERY_NAME` en los dos.
2. Usá el mismo nombre de carpeta en `DRAX_FILE_DIR`. El archivo restaura con el nombre original: si difiere, los archivos quedan en otro lugar.
3. Hacé y descargá un backup del **destino**, por las dudas.
4. Descargá los dos backups del origen y restauralos en el destino.

## Seguridad

- Las copias incluyen los datos de **todos** los tenants y no están cifradas.
- La descarga pide permiso, pero no la contraseña maestra.
- Dales estos permisos solo a administradores del sistema.

## Permisos

| Permiso | Qué habilita |
| --- | --- |
| `recovery:manage` | Abrir la pantalla |
| `recovery:dump` | Generar y descargar copias de la base |
| `recovery:restore` | Reemplazar la base |
| `recovery:fileBackup` | Generar y descargar copias de los archivos |
| `recovery:fileRestore` | Reemplazar los archivos |

## Lo que no hace

No cubre SQLite ni guarda en almacenamiento externo. Para recuperar la **contraseña** de un usuario, mirá [Identity](/modules/identity/#recuperar-el-acceso).
