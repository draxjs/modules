import {vi} from 'vitest'
import {createPinia} from 'pinia'
import {createI18n} from 'vue-i18n'
import {createVuetify} from 'vuetify'
import * as components from 'vuetify/components'
import {createMemoryHistory, createRouter} from 'vue-router'
//identity-vue y crud-vue se importan entre si: este orden evita clases sin definir
import '@drax/identity-vue'
import {DashboardCrudRoute} from '../src/routes/DashboardCrudRoute'

globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
} as any
globalThis.visualViewport = Object.assign(new EventTarget(), {width: 1024, height: 768}) as any
HTMLCanvasElement.prototype.getContext = (() => null) as any

export const createTestRouter = () => createRouter({
    history: createMemoryHistory(),
    routes: [{path: '/', component: {template: '<i/>'}}, ...DashboardCrudRoute]
})

export const createGlobal = (router = createTestRouter()) => ({
    plugins: [
        createPinia(),
        createI18n({legacy: false, locale: 'es', missingWarn: false, fallbackWarn: false, messages: {es: {}}}),
        createVuetify({components}),
        router
    ]
})

//El texto de cada fila devuelve el filtro recibido, para saber con que consulta se cargo
export const createEntity = () => {
    const role = (options: any) => options.filters?.[0]?.value ?? 'all'
    return {
        name: 'User',
        fields: [
            {name: 'role', type: 'string', label: 'role'},
            {name: 'tenant', type: 'ref', refDisplay: 'name', label: 'tenant'}
        ],
        headers: [{title: 'role', key: 'role'}],
        provider: {
            groupBy: vi.fn(async (options: any): Promise<any[]> => [{role: role(options), count: 2}]),
            paginate: vi.fn(async (options: any): Promise<any> => ({
                page: 1, limit: 10, total: 1, items: [{role: role(options), tenant: null}]
            }))
        }
    }
}

export const createCard = (entity: any, type: 'groupBy' | 'paginate', value = 'one', overrides: any = {}) => ({
    entity: 'User', entityInstance: entity, type, title: `Card ${value}`,
    filters: [{field: 'role', operator: 'eq', value}],
    layout: {cols: 12, sm: 12, md: 6, lg: 6, height: 400, cardVariant: 'outlined'},
    groupBy: {fields: ['role'], dateFormat: 'day', render: 'table'},
    paginate: {columns: ['role', 'tenant'], orderBy: 'role', order: 'desc'},
    ...overrides
}) as any
