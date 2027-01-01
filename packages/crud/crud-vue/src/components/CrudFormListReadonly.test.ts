import {mount} from '@vue/test-utils'
import {createPinia} from 'pinia'
import {createI18n} from 'vue-i18n'
import {createVuetify} from 'vuetify'
import * as components from 'vuetify/components'
import {beforeAll, expect, it, vi} from 'vitest'
import CrudFormList from './CrudFormList.vue'

vi.mock('./CrudFormField.vue', () => ({default: {name: 'CrudFormField', props: ['readonly'], template: '<div />'}}))

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}})
})

it.each([
  ['menu', 1280, true], ['menu', 1280, false],
  ['chips', 1280, true], ['chips', 1280, false],
  ['accordion', 1280, true], ['accordion', 1280, false],
  ['menu', 400, true], ['menu', 400, false],
] as const)('shows the %s list at %ipx with readonly=%s', async (arrayObjectUI, width, readonly) => {
  vi.stubGlobal('innerWidth', width)
  const wrapper = mount(CrudFormList, {
    props: {
      entity: {name: 'Task'} as any, readonly,
      field: {name: 'contacts', type: 'array.object', label: 'Contacts', default: [], arrayObjectUI,
        objectFields: [{name: 'name', type: 'string', label: 'Name', default: ''}]} as any,
      modelValue: [{name: 'Ana'}],
    },
    global: {plugins: [createPinia(), createVuetify({components}), createI18n({legacy: false, missingWarn: false})]},
  })

  expect(wrapper.text()).toContain('Ana')
  expect(wrapper.findAll('[id*="-add-"]')).toHaveLength(readonly ? 0 : 1)
  expect(wrapper.findAll('[id*="-remove-"]')).toHaveLength(readonly ? 0 : 1)
  const item = wrapper.get('[id$="-contacts-0"]')
  await (item.find('.v-expansion-panel-title').exists() ? item.get('.v-expansion-panel-title') : item).trigger('click')
  expect(wrapper.getComponent({name: 'CrudFormField'}).props('readonly')).toBe(readonly)
  wrapper.unmount()
})
