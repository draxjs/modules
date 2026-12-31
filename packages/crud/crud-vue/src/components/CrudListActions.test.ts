import {mount} from '@vue/test-utils'
import {createPinia, setActivePinia} from 'pinia'
import {defineComponent, effectScope, h} from 'vue'
import {beforeEach, describe, expect, it, vi} from 'vitest'
import {EntityCrud} from '../cruds/EntityCrud'
import {useCrud} from '../composables/UseCrud'
import CrudList from './CrudList.vue'
import CrudListGallery from './CrudListGallery.vue'
import CrudListTable from './CrudListTable.vue'

const push = vi.fn()
let permissions: string[] = []

vi.mock('vue-router', () => ({useRouter: () => ({push})}))
vi.mock('vue-i18n', () => ({useI18n: () => ({t: (key: string) => key, te: () => false})}))
vi.mock('@drax/identity-vue', () => ({
  useAuth: () => ({hasPermission: (permission: string) => permissions.includes(permission)}),
}))

const items = [{_id: '1', locked: false}, {_id: '2', locked: true}]

class ItemCrud extends EntityCrud {
  filterable = true
  redirectOnUpdate?: (item?: any) => string
  redirectOnDelete?: (item?: any) => string

  constructor() {
    super()
    this.name = 'Item'
  }

  get permissions() {
    return {manage: 'm', view: 'view', create: 'create', update: 'update', delete: 'delete'}
  }
  get headers() { return [{title: 'id', key: '_id'}] as any }
  get isFilterable() { return this.filterable }
  isItemDeletable(item?: any) { return !item.locked }
  get provider(): any {
    return {
      paginate: async () => ({items, total: 2, page: 1, limit: 10}),
      update: async (_id: string, data: any) => ({...data, _id}),
      delete: async () => true,
    }
  }
}

// Renders the toolbar and one actions slot per item, like v-data-table-server does.
const Table = defineComponent({
  setup(_, {slots}) {
    return () => h('div', [
      slots.top?.({}),
      ...items.map((item, index) => slots['item.actions']?.({item, index})),
    ])
  },
})
const slot = {template: '<div><slot /></div>'}
const VToolbar = {template: '<div><slot /><slot name="extension" /></div>'}

function render(component: any, entity: ItemCrud) {
  return mount(component, {
    props: {entity},
    global: {
      stubs: {
        VDataTableServer: Table, VToolbar, VToolbarTitle: slot, VCard: slot, VCardText: slot, VCardActions: slot,
        VCardTitle: slot, VAlert: true, VDivider: true, VDataTableFooter: true, VRow: slot, VCol: slot, VContainer: slot, VSpacer: true, VBtn: true, VTooltip: true,
        CrudImportButton: true, CrudExportButton: true, CrudGroupByButton: true, CrudColumnsButton: true,
        CrudSavedQueriesButton: true, CrudRefreshButton: true, CrudSearch: true, CrudExportList: true,
        CrudImportList: true, CrudFiltersDynamic: true, CrudRecordJson: true, CrudActiveFilters: true,
        CrudFilters: true, CrudFiltersAction: true, CrudCreateButton: true,
        CrudViewButton: true, CrudUpdateButton: true, CrudDeleteButton: true,
      },
      directives: {intersect: () => {}},
    },
  })
}

describe.each([['CrudListTable', CrudListTable], ['CrudListGallery', CrudListGallery], ['CrudList', CrudList]])('%s', (_name, component) => {
  beforeEach(() => {
    setActivePinia(createPinia())
    permissions = ['view', 'create', 'update', 'delete']
  })

  async function ready(entity: ItemCrud) {
    const scope = effectScope()
    await scope.run(() => useCrud(entity))!.doPaginate()
    scope.stop()
    const wrapper = render(component, entity)
    await wrapper.vm.$nextTick()
    return wrapper
  }

  it('hides delete for items that are not deletable', async () => {
    const wrapper = await ready(new ItemCrud())
    expect(wrapper.findAll('crud-update-button-stub').length).toBe(2)
    expect(wrapper.findAll('crud-delete-button-stub').length).toBe(1)
  })

  it('shows create only with its permission', async () => {
    const entity = new ItemCrud()
    expect((await ready(entity)).find('crud-create-button-stub').exists()).toBe(true)
    permissions = ['view']
    expect((await ready(entity)).find('crud-create-button-stub').exists()).toBe(false)
  })

  it('isFilterable turns off every filter control', async () => {
    const entity = new ItemCrud()
    expect((await ready(entity)).find('crud-filters-stub').exists()).toBe(true)
    entity.filterable = false
    const wrapper = await ready(entity)
    for (const control of ['crud-filters-stub', 'crud-filters-action-stub', 'crud-filters-dynamic-stub', '#crud-filter-button-wrapper']) {
      expect(wrapper.find(control).exists()).toBe(false)
    }
  })
})

describe('redirects', () => {
  it('navigates after update and delete only when configured', async () => {
    setActivePinia(createPinia())
    const entity = new ItemCrud()
    const scope = effectScope()
    const crud = scope.run(() => useCrud(entity))!

    crud.onEdit({_id: '1'})
    await crud.onSubmit({_id: '1'})
    expect(push).not.toHaveBeenCalled()

    entity.redirectOnUpdate = item => `/items/${item._id}`
    entity.redirectOnDelete = item => `/items?deleted=${item._id}`
    crud.onEdit({_id: '1'})
    expect((await crud.onSubmit({_id: '1'})).status).toBe('updated')
    expect(push).toHaveBeenLastCalledWith('/items/1')
    crud.onDelete({_id: '1'})
    expect((await crud.onSubmit({_id: '1'})).status).toBe('deleted')
    expect(push).toHaveBeenLastCalledWith('/items?deleted=1')
    scope.stop()
  })
})
