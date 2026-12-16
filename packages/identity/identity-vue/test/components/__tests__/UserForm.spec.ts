import {afterEach, describe, expect, it, vi} from 'vitest'
import {flushPromises, mount} from '@vue/test-utils'
import {reactive} from 'vue'
import UserForm from '../../../src/cruds/user-crud/UserForm.vue'

const {store, auth} = vi.hoisted(() => ({
  store: {operation: 'edit', resetErrors: vi.fn()},
  auth: {authUser: {tenant: {_id: 'session'}}}
}))
vi.mock('@drax/crud-vue', () => ({useCrudStore: () => store, useFormUtils: () => ({readonly: false})}))
vi.mock('@drax/common-vue', () => ({useI18nValidation: () => ({$ta: () => ''})}))
vi.mock('vue-i18n', () => ({useI18n: () => ({t: (key: string) => key, te: () => false})}))
vi.mock('../../../src/stores/AuthStore', () => ({useAuthStore: () => auth}))
vi.mock('../../../src/stores/IdentityCrudStore', () => ({useIdentityCrudStore: () => ({userCrud: {name: 'user'}})}))
vi.mock('../../../src/composables/useAuth', () => ({useAuth: () => ({hasPermission: () => true})}))
vi.mock('../../../src/composables/useTenant', () => ({useTenant: () => ({fetchTenant: async () => [], loading: {value: false}})}))
vi.mock('../../../src/composables/useRole', () => ({useRole: () => ({fetchRole: async () => [
  {_id: 'restricted', allowPersistentTenant: false}, {_id: 'legacy'}, {_id: 'allowed', allowPersistentTenant: true}
]})}))
vi.mock('../../../src/components/PasswordPolicy/PasswordPolicyInput.vue', () => ({default: {template: '<input />'}}))

async function render(operation: string, role: string) {
  vi.stubEnv('VITE_DRAX_TENANT', 'ENABLE')
  store.operation = operation
  const model = reactive({role, tenant: 'previous'})
  const container = {template: '<div><slot /></div>'}
  const wrapper = mount(UserForm, {props: {modelValue: model}, global: {stubs: {
    VCard: container, VCardText: container, VRow: container, VCol: container, VCardActions: container,
    VCardSubtitle: true, VAlert: true, VTextField: {template: '<input />'}, VSwitch: true, VBtn: true, VSpacer: true,
    VForm: {template: '<form><slot /></form>', methods: {validate() { this.$emit('update:modelValue', true) }}},
    VSelect: {name: 'VSelect', props: ['modelValue', 'disabled'], template: '<select />'}
  }}})
  await flushPromises()
  const [roleField, tenantField] = wrapper.findAllComponents({name: 'VSelect'})
  return {wrapper, model, roleField, tenantField}
}

afterEach(() => vi.unstubAllEnvs())

describe('UserForm persistent tenant', () => {
  it.each(['create', 'edit'])('clears an initially restricted role and submits null on %s', async operation => {
    const {wrapper, model, tenantField} = await render(operation, 'restricted')
    expect(model.tenant).toBeNull()
    expect(tenantField.props()).toMatchObject({disabled: true, modelValue: null})
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.emitted('submit')?.[0][0]).toMatchObject({tenant: null})
  })

  it('clears on role change and enables legacy roles without restoring the previous tenant', async () => {
    const {roleField, tenantField} = await render('edit', 'allowed')
    expect(tenantField.props()).toMatchObject({disabled: false, modelValue: 'previous'})
    roleField.vm.$emit('update:modelValue', 'restricted')
    await flushPromises()
    expect(tenantField.props()).toMatchObject({disabled: true, modelValue: null})
    roleField.vm.$emit('update:modelValue', 'legacy')
    await flushPromises()
    expect(tenantField.props()).toMatchObject({disabled: false, modelValue: null})
  })
})
