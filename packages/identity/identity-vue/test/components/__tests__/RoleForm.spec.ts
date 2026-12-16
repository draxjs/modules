import {describe, expect, it, vi} from 'vitest'
import {flushPromises, mount} from '@vue/test-utils'
import {reactive} from 'vue'
import RoleForm from '../../../src/cruds/role-crud/RoleForm.vue'

const store = vi.hoisted(() => ({operation: 'create', resetErrors: vi.fn()}))
vi.mock('@drax/crud-vue', () => ({useCrudStore: () => store, useFormUtils: () => ({readonly: false})}))
vi.mock('@drax/common-vue', () => ({
  useI18nValidation: () => ({$ta: () => ''}),
  IconCombobox: {template: '<div />'}, ColorCombobox: {template: '<div />'}
}))
vi.mock('vue-i18n', () => ({useI18n: () => ({t: (key: string) => key, te: () => false})}))
vi.mock('../../../src/stores/IdentityCrudStore', () => ({useIdentityCrudStore: () => ({roleCrud: {name: 'role'}})}))
vi.mock('../../../src/combobox/RoleCombobox.vue', () => ({default: {template: '<div />'}}))
vi.mock('../../../src/components/PermissionSelector/PermissionSelector.vue', () => ({default: {template: '<div />'}}))

describe('RoleForm tenant policy', () => {
  it.each([
    {operation: 'create', initial: undefined, selected: 'required'},
    {operation: 'edit', initial: 'required', selected: 'forbidden'}
  ])('presents all policies and submits the selection on $operation', async ({operation, initial, selected}) => {
    store.operation = operation
    const model = reactive({name: 'Member', tenantPolicy: initial})
    const container = {template: '<div><slot /></div>'}
    const wrapper = mount(RoleForm, {props: {modelValue: model}, global: {stubs: {
      VCard: container, VCardText: container, VCardActions: container,
      VCardSubtitle: true, VAlert: true, VTextField: {template: '<input />'}, VBtn: true, VSpacer: true,
      VForm: {template: '<form><slot /></form>', methods: {validate() { this.$emit('update:modelValue', true) }}},
      VSelect: {name: 'VSelect', props: ['modelValue', 'items'], template: '<select />'}
    }}})
    const selector = wrapper.getComponent({name: 'VSelect'})
    expect(selector.props('modelValue')).toBe(initial ?? 'optional')
    expect(selector.props('items')).toEqual(['required', 'optional', 'forbidden'].map(value => ({
      title: 'role.tenantPolicy.' + value, value
    })))
    selector.vm.$emit('update:modelValue', selected)
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.emitted('submit')?.[0][0]).toMatchObject({tenantPolicy: selected})
  })
})
