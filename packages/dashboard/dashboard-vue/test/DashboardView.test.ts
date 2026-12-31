import {describe, expect, it} from 'vitest'
import {flushPromises, mount} from '@vue/test-utils'
import {reactive} from 'vue'
import {createCard, createEntity, createGlobal} from './setup'
import DashboardView from '../src/components/DashboardView/DashboardView.vue'

const board = (...cards: any[]) => ({identifier: 'board', title: 'Board', cards})
const render = async (dashboard: any) => {
    const wrapper = mount(DashboardView, {props: {dashboard}, global: createGlobal()})
    await flushPromises()
    return wrapper
}

describe.each(['groupBy', 'paginate'] as const)('%s card', (type) => {
    it('shows the data of the new dashboard when it is replaced', async () => {
        const entity = createEntity()
        const wrapper = await render(board(createCard(entity, type, 'one')))
        expect(wrapper.find('tbody').text()).toContain('one')

        await wrapper.setProps({dashboard: board(createCard(entity, type, 'two'))})
        await flushPromises()
        expect(wrapper.find('tbody').text()).toContain('two')
        expect(wrapper.find('tbody').text()).not.toContain('one')
    })

    it('reloads when a filter changes', async () => {
        const dashboard = reactive(board(createCard(createEntity(), type, 'one')))
        const wrapper = await render(dashboard)

        dashboard.cards[0].filters[0].value = 'two'
        await flushPromises()
        expect(wrapper.find('tbody').text()).toContain('two')
    })

    it('ignores a slow response of a previous query', async () => {
        const entity = createEntity()
        const wrapper = await render(board(createCard(entity, type, 'one')))
        const answer = entity.provider[type].getMockImplementation() as any
        let releaseSlow = () => {}
        entity.provider[type].mockImplementationOnce((options: any) =>
            new Promise(resolve => { releaseSlow = () => resolve(answer(options)) }) as any)

        await wrapper.setProps({dashboard: board(createCard(entity, type, 'slow'))})
        await wrapper.setProps({dashboard: board(createCard(entity, type, 'last'))})
        await flushPromises()
        releaseSlow()
        await flushPromises()
        expect(wrapper.find('tbody').text()).toContain('last')
    })
})

describe('paginate card', () => {
    it('requests the configured order', async () => {
        const entity = createEntity()
        await render(board(createCard(entity, 'paginate')))
        expect(entity.provider.paginate.mock.calls[0][0]).toMatchObject({orderBy: 'role', order: 'desc'})
    })

    it('does not send an empty order', async () => {
        const entity = createEntity()
        await render(board(createCard(entity, 'paginate', 'one', {paginate: {columns: ['role'], orderBy: null, order: null}})))
        const options = entity.provider.paginate.mock.calls[0][0]
        expect(options.orderBy).toBeUndefined()
        expect(options.order).toBeUndefined()
    })

    it('renders references with and without value', async () => {
        const entity = createEntity()
        entity.provider.paginate.mockResolvedValue({page: 1, limit: 10, total: 2, items: [
            {role: 'without', tenant: null}, {role: 'with', tenant: {_id: '1', name: 'Acme'}}
        ]})
        const wrapper = await render(board(createCard(entity, 'paginate')))
        expect(wrapper.find('tbody').text()).toContain('without')
        expect(wrapper.find('tbody').text()).toContain('Acme')
    })
})
