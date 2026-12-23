import {describe, expect, it, vi} from 'vitest'
import {flushPromises, mount} from '@vue/test-utils'
import {nextTick} from 'vue'
import {createPinia} from 'pinia'
import {createI18n} from 'vue-i18n'
import {createVuetify} from 'vuetify'
import merge from 'deepmerge'
import {CommonI18nMessages} from '@drax/common-front'
import {IdentityI18nMessages, UserSystemFactory} from '@drax/identity-front'
import {useCrudStore} from '@drax/crud-vue'
import IdentityUserGroupBy from '../../../src/components/IdentityUserGroupBy/IdentityUserGroupBy.vue'
import UserCrudPage from '../../../src/pages/crud/UserCrudPage.vue'
import TenantCrudPage from '../../../src/pages/crud/TenantCrudPage.vue'

vi.mock('vue-router', () => ({useRouter: () => ({}), useRoute: () => ({query: {}})}))
vi.mock('@drax/identity-vue', () => ({useAuth: () => ({hasPermission: () => true})}))
vi.mock('../../../src/composables/useAuth', () => ({useAuth: () => ({hasPermission: () => true})}))

function createTestI18n() {
  return createI18n({legacy: false, locale: 'es', messages: merge(CommonI18nMessages, IdentityI18nMessages)})
}

const container = {template: '<div><slot /></div>'}
const stubs = {
  VDataTableServer: {
    props: ['headers'],
    template: `<div>
      <b>{{ headers.find(h => h.key === 'active').title }}</b>
      <span class="on"><slot name="item.active" :value="true" /></span>
      <span class="off"><slot name="item.active" :value="false" /></span>
    </div>`
  },
  VDialog: {props: ['modelValue'], template: '<div v-if="modelValue"><slot /></div>'},
  VContainer: container, VCard: container, VCardText: container, VRow: container, VCol: container,
  VCardActions: container, VForm: container, VChip: container, VToolbar: true, VBtn: true, VSpacer: true,
  VTextField: {name: 'VTextField', props: ['rules'], template: '<input />'},
  VDateInput: {inheritAttrs: false, template: '<input />'}, RoleCombobox: true, TenantCombobox: true, PasswordPolicyInput: true,
  CrudNotify: true, CrudAi: true
}

describe.each([['User', UserCrudPage], ['Tenant', TenantCrudPage]] as const)('%s CRUD', (name, page) => {
  it.each(['create', 'edit', 'view'] as const)('translates the list and %s form on locale change', async operation => {
    const i18n = createTestI18n()
    const wrapper = mount(page, {global: {plugins: [createPinia(), i18n, createVuetify()], stubs}})
    const store = useCrudStore(name)
    store.operation = operation
    store.form = {active: false}
    store.dialog = true
    for (const [locale, active, inactive, required] of [
      ['es', 'Activo', 'Inactivo', 'Campo requerido'],
      ['en', 'Active', 'Inactive', 'Field Required']
    ]) {
      i18n.global.locale.value = locale
      await nextTick()
      expect(wrapper.get('b').text()).toBe(active)
      expect(wrapper.get('.on').text()).toBe(active)
      expect(wrapper.get('.off').text()).toBe(inactive)
      const toggle = wrapper.getComponent({name: 'VSwitch'})
      expect(toggle.get('label').text()).toBe(active)
      expect(toggle.props('readonly')).toBe(operation === 'view')
      const rule = wrapper.getComponent({name: 'VTextField'}).props('rules')[0]
      expect(rule('')).toBe(required)
      expect(rule('Test')).toBe(true)
    }
    wrapper.unmount()
  })
})

it('translates loading, retry and missing roles in the user dashboard', async () => {
  const i18n = createTestI18n()
  const groupBy = vi.spyOn(UserSystemFactory.getInstance(), 'groupBy')
    .mockRejectedValueOnce(new Error('Offline'))
    .mockResolvedValueOnce([{_id: 'none', count: 1}])
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    const wrapper = mount(IdentityUserGroupBy, {global: {
      plugins: [i18n],
      stubs: {...stubs, VProgressCircular: true, VIcon: true, VAlert: container, VBtn: {template: '<button><slot /></button>'}}
    }})
    await nextTick()
    expect(wrapper.text()).toContain('Cargando...')
    await flushPromises()
    expect(wrapper.text()).toContain('Error al cargar los datos de usuarios')
    expect(wrapper.get('button').text()).toBe('Reintentar')
    i18n.global.locale.value = 'en'
    await nextTick()
    expect(wrapper.text()).toContain('Error loading user data')
    expect(wrapper.get('button').text()).toBe('Retry')
    await wrapper.get('button').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('No role')
    i18n.global.locale.value = 'es'
    await nextTick()
    expect(wrapper.text()).toContain('Sin rol')
    wrapper.unmount()
  } finally {
    groupBy.mockRestore()
    log.mockRestore()
  }
})
