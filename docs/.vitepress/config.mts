import {defineConfig} from 'vitepress'
import {grupos} from './modulos'

const barraLateral = [
  {
    text: 'Guía',
    items: [
      {text: 'Qué es Drax', link: '/guia/que-es-drax'},
      {text: 'Primeros pasos', link: '/guia/primeros-pasos'},
      {text: 'Tu primera entidad', link: '/guia/primera-entidad'},
      {text: 'Cómo funciona', link: '/guia/como-funciona'},
      {text: 'Permisos y tenants', link: '/guia/permisos-y-tenants'},
      {text: 'Montar los módulos', link: '/guia/montar-los-modulos'},
      {text: 'Desarrollar con IA', link: '/guia/desarrollar-con-ia'},
    ],
  },
  ...grupos.map(grupo => ({
    text: grupo.titulo,
    items: grupo.modulos.map(modulo => ({
      text: modulo.nombre,
      link: `/modules/${modulo.id}/`,
      ...(modulo.paginas && {
        collapsed: true,
        items: [
          ...modulo.paginas.map(pagina => ({text: pagina.texto, link: `/modules/${modulo.id}/${pagina.ruta}`})),
          ...(modulo.id === 'ai' ? [{text: 'Diseño interno del router', link: '/agent-router'}] : []),
        ],
      }),
    })),
  })),
  {
    text: 'Referencia',
    items: [
      {text: 'Variables de entorno', link: '/referencia/variables-de-entorno'},
      {text: 'Permisos', link: '/referencia/permisos'},
    ],
  },
]

export default defineConfig({
  lang: 'es',
  title: 'Drax',
  description: 'Documentación de Drax, el framework para aplicaciones de gestión con Vue y Fastify',
  base: '/modules/',
  themeConfig: {
    search: {
      provider: 'local',
      options: {
        translations: {
          button: {buttonText: 'Buscar', buttonAriaLabel: 'Buscar'},
          modal: {
            noResultsText: 'Sin resultados para',
            resetButtonTitle: 'Borrar la búsqueda',
            footer: {selectText: 'para elegir', navigateText: 'para moverte', closeText: 'para cerrar'},
          },
        },
      },
    },
    outline: {level: [2, 3], label: 'En esta página'},
    docFooter: {prev: 'Anterior', next: 'Siguiente'},
    darkModeSwitchLabel: 'Tema',
    sidebarMenuLabel: 'Menú',
    returnToTopLabel: 'Volver arriba',
    nav: [
      {text: 'Guía', link: '/guia/que-es-drax', activeMatch: '/guia/'},
      {
        text: 'Módulos',
        activeMatch: '/modules/',
        items: grupos.map(grupo => ({
          text: grupo.titulo,
          items: grupo.modulos.map(modulo => ({text: modulo.nombre, link: `/modules/${modulo.id}/`})),
        })),
      },
      {text: 'Referencia', link: '/referencia/variables-de-entorno', activeMatch: '/referencia/'},
    ],
    sidebar: barraLateral,
    socialLinks: [{icon: 'github', link: 'https://github.com/draxjs/modules'}],
  },
})
