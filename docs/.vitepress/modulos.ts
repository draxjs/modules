export interface Pagina {
  texto: string
  ruta: string
}

export interface Modulo {
  id: string
  nombre: string
  texto: string
  paginas?: Pagina[]
}

export interface Grupo {
  titulo: string
  texto: string
  modulos: Modulo[]
}

// Fuente única de la barra lateral y del mapa de módulos.
export const grupos: Grupo[] = [
  {
    titulo: 'Base',
    texto: 'Lo que usa toda aplicación Drax.',
    modulos: [
      {id: 'arch', nombre: 'Arch', texto: 'Genera los archivos de una entidad a partir de un esquema.'},
      {
        id: 'crud', nombre: 'Crud', texto: 'Listado, formulario, API y lógica de cada entidad.',
        paginas: [
          {texto: 'Personalizar la pantalla', ruta: 'pantalla'},
          {texto: 'Lógica en el backend', ruta: 'backend'},
          {texto: 'Consultas y filtros', ruta: 'consultas'},
        ],
      },
      {id: 'common', nombre: 'Common', texto: 'Errores, configuración, cache, conexiones y cliente HTTP.'},
    ],
  },
  {
    titulo: 'Acceso',
    texto: 'Quién entra y qué puede hacer.',
    modulos: [
      {
        id: 'identity', nombre: 'Identity', texto: 'Usuarios, login, roles, permisos, tenants y API keys.',
        paginas: [
          {texto: 'Pantallas y sesión', ruta: 'pantallas'},
          {texto: 'Login externo', ruta: 'login-externo'},
          {texto: 'API REST', ruta: 'api'},
        ],
      },
      {id: 'ldap', nombre: 'LDAP', texto: 'Login con las cuentas de un directorio corporativo.'},
    ],
  },
  {
    titulo: 'Datos y contenido',
    texto: 'Qué se guarda y cómo se muestra.',
    modulos: [
      {id: 'media', nombre: 'Media', texto: 'Subida, descarga y administración de archivos.'},
      {id: 'dynamic', nombre: 'Dynamic', texto: 'Entidades que un administrador diseña desde la web.'},
      {id: 'dashboard', nombre: 'Dashboard', texto: 'Tableros con gráficos, totales y listados.'},
    ],
  },
  {
    titulo: 'Operación',
    texto: 'Lo que hace falta cuando la aplicación está en uso.',
    modulos: [
      {id: 'settings', nombre: 'Settings', texto: 'Ajustes editables desde una pantalla, sin redeploy.'},
      {id: 'audit', nombre: 'Audit', texto: 'Quién hizo qué, cuándo y qué valores cambió.'},
      {id: 'email', nombre: 'Email', texto: 'Envío de correos con la marca del proyecto.'},
      {id: 'recovery', nombre: 'Recovery', texto: 'Backup y restauración de la base y los archivos.'},
    ],
  },
  {
    titulo: 'Inteligencia artificial',
    texto: 'Modelos y asistentes sobre tus propios datos.',
    modulos: [
      {
        id: 'ai', nombre: 'AI', texto: 'Prompts, agentes que operan entidades, chat y voz.',
        paginas: [
          {texto: 'Agentes y router', ruta: 'agentes'},
          {texto: 'Prompts y proveedores', ruta: 'prompts'},
        ],
      },
    ],
  },
]
