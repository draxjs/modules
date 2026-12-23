// @vitest-environment jsdom
import {expect, it, vi} from 'vitest'
import {createPinia, setActivePinia} from 'pinia'
import {useCrudStore} from '@drax/crud-vue'
import {mount} from '@vue/test-utils'
import {createI18n} from 'vue-i18n'
import {reactive} from 'vue'
import {multipleOptionsRequired} from '@drax/dynamic-share'
import {DynamicEntityI18n} from '../src/i18n/DynamicEntity-i18n'
import DynamicFieldEditor from '../src/components/DynamicFieldEditor.vue'

vi.mock('@drax/crud-vue', () => import('@drax/crud-vue/src/stores/UseCrudStore'))

it.each([
  ['es', 'colors: tenés que ingresar al menos una opción en Valores permitidos'],
  ['en', 'colors: enter at least one option in Allowed values'],
])('translates the field name and error in %s', (locale, expected) => {
  const i18n = createI18n({legacy: false, locale, messages: DynamicEntityI18n})
  expect(i18n.global.t(multipleOptionsRequired, {name: 'colors'})).toBe(expected)
})

it('clears only the corrected nested multiple choice error', async () => {
  const path = 'fields.0.fields'
  setActivePinia(createPinia())
  const store = useCrudStore('DynamicEntity')
  store.setInputErrors({
    [path + '.0.options']: [multipleOptionsRequired],
    [path + '.1.options']: [multipleOptionsRequired],
  })
  const i18n = createI18n({legacy: false, locale: 'es', missingWarn: false, messages: DynamicEntityI18n})
  const wrapper = mount(DynamicFieldEditor, {
    props: {path, entityName: 'DynamicEntity', modelValue: reactive(['colors', 'sizes'].map(name =>
      ({name, label: name, type: 'array.enum' as const, options: []})))},
    global: {
      plugins: [i18n],
      config: {warnHandler: () => {}},
      stubs: {
        'v-combobox': {name: 'Options', props: ['error'], template: '<div />'},
        'v-select': {name: 'FieldType', template: '<div />'},
      },
    },
  })
  const options = wrapper.findComponent({name: 'Options'})
  expect(options.props('error')).toBe(true)
  options.vm.$emit('update:modelValue', ['  '])
  await wrapper.vm.$nextTick()
  expect(options.props('error')).toBe(true)
  store.setInputErrors({...store.inputErrors, [path + '.0.options']: [multipleOptionsRequired, 'validation.dynamic_options_limit']})
  options.vm.$emit('update:modelValue', ['Blue'])
  await wrapper.vm.$nextTick()
  expect(options.props('error')).toBe(false)
  expect(store.inputErrors).toEqual({
    [path + '.0.options']: ['validation.dynamic_options_limit'],
    [path + '.1.options']: [multipleOptionsRequired],
  })
  await wrapper.findAll('.field-editor__select')[1].trigger('click')
  expect(wrapper.getComponent({name: 'Options'}).props('error')).toBe(true)
  wrapper.getComponent({name: 'FieldType'}).vm.$emit('update:modelValue', 'string')
  await wrapper.vm.$nextTick()
  expect(store.inputErrors).toEqual({[path + '.0.options']: ['validation.dynamic_options_limit']})
  wrapper.unmount()
})
