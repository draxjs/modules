import {describe, expect, it} from 'vitest'
import {flushPromises, mount} from '@vue/test-utils'
import {createPinia, setActivePinia} from 'pinia'
import {createI18n} from 'vue-i18n'
import {createVuetify} from 'vuetify'
import * as components from 'vuetify/components'
//identity-vue y crud-vue se importan entre si: este orden evita clases sin definir
import '@drax/identity-vue'
import {useCrudStore} from '@drax/crud-vue'
import {AuditI18nMessages} from '@drax/audit-front'
import AuditCrud from '../src/cruds/AuditCrud'
import AuditDashboard from '../src/components/AuditDashboard.vue'
import AuditCrudPage from '../src/pages/crud/AuditCrudPage.vue'
import AuditCrudDashboardPage from '../src/pages/crud/AuditCrudDashboardPage.vue'

globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
} as any

const createGlobal = (stubs: any) => ({
    plugins: [
        createPinia(),
        createI18n({legacy: false, locale: 'es', messages: AuditI18nMessages as any}),
        createVuetify({components})
    ],
    stubs
})

const crudStub = {name: 'Crud', props: ['entity'], template: '<div><slot name="form" /></div>'}

describe('AuditCrud', () => {
    it('shows the main columns first and only uses existing keys', () => {
        const crud = AuditCrud.instance
        const keys = crud.headers.map(header => header.key)
        expect(crud.selectedHeaders).toEqual(['createdAt', 'action', 'entity', 'tenant', 'user', 'changes'])
        expect(keys).toEqual(expect.arrayContaining([...crud.selectedHeaders, 'resourceId', 'apiKey']))
        expect(crud.exportHeaders.length).toBe(crud.exportHeadersTranslate.length)
    })

    it('translates every filter', () => {
        const fields = (AuditI18nMessages as any).es.audit.field
        for (const filter of AuditCrud.instance.filters) expect(fields).toHaveProperty(filter.label)
    })
})

describe.each([['list', AuditCrudPage], ['dashboard', AuditCrudDashboardPage]])('%s page', (_name, page) => {
    it('shows the selected audit in the detail', async () => {
        const global = createGlobal({Crud: crudStub, AuditDashboard: true})
        setActivePinia(global.plugins[0] as any)
        useCrudStore('Audit').setForm({
            _id: '1', entity: 'Product', action: 'exported', user: {id: 'u1', username: 'ana', rolName: 'Admin'}, ip: '', userAgent: ''
        })
        const wrapper = mount(page as any, {global})
        await flushPromises()
        expect(wrapper.text()).toContain('ana')
        expect(wrapper.text()).toContain('Exportado')
    })
})

describe('AuditDashboard', () => {
    it('includes the whole selected day and translates the cards', async () => {
        const wrapper = mount(AuditDashboard, {
            global: createGlobal({
                DashboardView: {name: 'DashboardView', props: ['dashboard'], template: '<div/>'},
                VDateInput: {name: 'VDateInput', props: ['modelValue', 'label'], template: '<div/>'}
            })
        })
        const inputs = wrapper.findAllComponents({name: 'VDateInput'})
        const board = () => wrapper.findComponent({name: 'DashboardView'}).props('dashboard') as any
        expect(inputs.map(input => input.props('label'))).toEqual(['Desde', 'Hasta'])
        expect(board().cards[1].title).toBe('Auditorías por usuario')

        inputs[1].vm.$emit('update:modelValue', new Date(2026, 0, 15))
        await flushPromises()
        const to = board().cards.map((card: any) => card.filters[1].value.getTime())
        expect(new Set(to)).toEqual(new Set([new Date(2026, 0, 15, 23, 59, 59, 999).getTime()]))

        inputs[1].vm.$emit('update:modelValue', null)
        await flushPromises()
        expect(board().cards[0].filters).toHaveLength(1)
    })
})
