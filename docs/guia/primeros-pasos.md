# Primeros pasos

La forma más corta de empezar es el [scaffold](https://github.com/draxjs/scaffold): una aplicación completa, con los módulos principales ya conectados, lista para que sumes tus entidades.

## Qué necesitás

- **Node.js** 22.12 o posterior.
- **MongoDB** corriendo en tu máquina. Para probar sin instalarlo, podés usar SQLite.

## Levantar la aplicación

```bash
git clone https://github.com/draxjs/scaffold.git mi-app
cd mi-app
cp back/.env.example back/.env
```

Abrí `back/.env` y revisá al menos estas variables:

```bash
DRAX_JWT_SECRET=un-texto-largo-y-secreto
DRAX_APIKEY_SECRET=otro-texto-largo-y-secreto
DRAX_DB_ENGINE=mongo
DRAX_MONGO_URI=mongodb://127.0.0.1:27017/mi-app
```

Para usar SQLite, poné `DRAX_DB_ENGINE=sqlite`; los datos quedan en el archivo que indica `DRAX_SQLITE_FILE`.

Después, en dos terminales:

```bash
# Terminal 1: API en http://localhost:8080
cd back
npm install
npm run back
```

```bash
# Terminal 2: aplicación en http://localhost:3080
cd front
npm install
npm run front
```

Entrá a `http://localhost:3080` con el usuario `root` y la contraseña `root.123`.

![Pantalla de login](/img/login.png)

::: warning Antes de publicar
El usuario `root` se crea en el primer arranque con los datos de `back/src/setup/data/users/root-user.ts`. Cambiá su contraseña y los secretos del `.env` antes de exponer la aplicación.
:::

## Qué hay adentro

| Carpeta | Qué contiene |
| --- | --- |
| `arch/` | Los esquemas de tus entidades y el generador. Solo se usa en desarrollo |
| `back/` | La API. Tu código va en `back/src/modules/` |
| `front/` | La aplicación Vue. Tu código va en `front/src/modules/` |

Las tres se instalan y ejecutan por separado. En `back/` y `front/` vas a encontrar además una carpeta `setup/`, que se ejecuta al arrancar: ahí se cargan los permisos, los roles, los ajustes y el resto de la configuración inicial.

## Explorar lo que ya funciona

Con `root` podés recorrer la administración sin escribir código:

- **Usuarios y roles**: creá un rol con pocos permisos y entrá con otro usuario. El menú y los botones cambian solos.
- **Ajustes**: valores que se editan desde la pantalla, como el nombre de la aplicación.
- **Auditoría**: cada cambio que hiciste ya quedó registrado.
- **Documentación de la API**: está en `http://localhost:8080/api/docs`.

## Trabajar sobre el propio Drax

Si querés modificar los packages y no solo usarlos, cloná [draxjs/modules](https://github.com/draxjs/modules). Incluye **Zuite**, una aplicación de ejemplo enlazada a los packages locales:

```bash
git clone https://github.com/draxjs/modules.git
cd modules
npm run setup                                 # instala, compila y crea el .env
npm run back --workspace @drax/zuite-back     # API en http://localhost:8082
npm run front --workspace @drax/zuite-front   # aplicación en http://localhost:3000
```

## Siguiente paso

Ya tenés la aplicación. Ahora [creá tu primera entidad](./primera-entidad).
