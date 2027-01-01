import type {Theme} from 'vitepress'
import DefaultTheme from 'vitepress/theme'
import Flujo from './components/Flujo.vue'
import MapaModulos from './components/MapaModulos.vue'
import './custom.css'

export default {
  extends: DefaultTheme,
  enhanceApp({app}) {
    app.component('Flujo', Flujo)
    app.component('MapaModulos', MapaModulos)
  },
} satisfies Theme
