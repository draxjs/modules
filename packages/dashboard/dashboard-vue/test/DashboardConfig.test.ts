import {afterEach, describe, expect, it, vi} from 'vitest'
import {enableAutoUnmount, flushPromises, mount} from '@vue/test-utils'
import {VTextField, VSelect} from 'vuetify/components'
import {defineComponent, h, ref} from 'vue'
import {VApp} from 'vuetify/components'
import {DashboardProvider} from '@drax/dashboard-front'
import {createCard, createEntity, createGlobal, createTestRouter} from './setup'
import DashboardCardEditor from '../src/components/DashboardConfig/DashboardCardEditor.vue'
import DashboardConfig from '../src/components/DashboardConfig/DashboardConfig.vue'
import DashboardConfigPage from '../src/pages/DashboardConfigPage.vue'

enableAutoUnmount(afterEach)
afterEach(() => vi.restoreAllMocks())

describe('DashboardCardEditor', () => {
    const edit = async (change: (wrapper: any) => Promise<void>) => {
        const wrapper = mount(DashboardCardEditor, {
            props: {modelValue: createCard(undefined, 'groupBy', 'one', {entity: '', filters: []})},
            global: createGlobal()
        })
        await change(wrapper)
        await wrapper.findAll('button').find((b: any) => b.text().includes('Guardar'))!.trigger('click')
        return wrapper.emitted('update:modelValue')![0][0] as any
    }
    const height = (value: string) => (wrapper: any) => wrapper.findAllComponents(VTextField)
        .find((c: any) => c.props('label') === 'Altura').find('input').setValue(value)

    it('saves the height as a number', async () => {
        expect((await edit(height('500'))).layout.height).toBe(500)
    })

    it('falls back to the default height when it is cleared', async () => {
        expect((await edit(height(''))).layout.height).toBe(450)
    })

    it('falls back to day when the date format is cleared', async () => {
        const card = await edit(async wrapper => {
            await wrapper.findAllComponents(VSelect)
                .find((c: any) => c.props('label')?.startsWith('Formato de Fecha')).vm.$emit('update:modelValue', null)
        })
        expect(card.groupBy.dateFormat).toBe('day')
    })
})

describe('DashboardConfig', () => {
    it('keeps each chart next to its title after deleting and moving cards', async () => {
        vi.stubGlobal('confirm', () => true)
        const entity = createEntity()
        const model = ref({identifier: 'b', title: 'B', cards: ['one', 'two', 'three'].map(v => createCard(entity, 'groupBy', v))})
        const wrapper = mount(defineComponent(() => () => h(DashboardConfig, {
            modelValue: model.value, 'onUpdate:modelValue': (v: any) => { model.value = v }
        })), {global: createGlobal()})
        await flushPromises()
        const content = () => wrapper.findAll('.hover-card').map(c => [c.find('.v-card-title').text(), c.find('tbody').text()])
        const expectAligned = (values: string[]) => {
            expect(content().map(([title]) => title)).toEqual(values.map(v => `Card ${v}`))
            content().forEach(([, body], i) => expect(body).toContain(values[i]))
        }

        await wrapper.find('[title="Eliminar"]').trigger('click')
        await flushPromises()
        expectAligned(['two', 'three'])

        await wrapper.findAll('.hover-card')[0].trigger('dragstart')
        await wrapper.findAll('.drop-zone')[1].trigger('drop')
        await flushPromises()
        expectAligned(['three', 'two'])
    })
})

describe('DashboardConfigPage', () => {
    it('tells the user when saving fails', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined)
        vi.spyOn(DashboardProvider.instance, 'findOne').mockResolvedValue({_id: '1', identifier: 'b', title: 'B', cards: []})
        const update = vi.spyOn(DashboardProvider.instance, 'update').mockRejectedValue(new Error('fail'))
        const router = createTestRouter()
        await router.push('/dashboard/config/b')
        const wrapper = mount(defineComponent(() => () => h(VApp, () => h(DashboardConfigPage))), {
            global: createGlobal(router), attachTo: document.body
        })
        await flushPromises()

        wrapper.findComponent(DashboardConfig).vm.$emit('dashboardUpdated')
        await flushPromises()
        expect(update).toHaveBeenCalledOnce()
        expect(document.body.textContent).toContain('No se pudo guardar')
    })
})
