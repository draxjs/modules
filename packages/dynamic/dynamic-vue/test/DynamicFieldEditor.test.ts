// @vitest-environment jsdom
import {expect, it, vi} from 'vitest'
import {createPinia, setActivePinia} from 'pinia'
import {useCrudStore} from '@drax/crud-vue'
import {mount} from '@vue/test-utils'
import {createI18n} from 'vue-i18n'
import {reactive} from 'vue'
import {multipleOptionsRequired} from '@drax/dynamic-share'
import type {DynamicField} from '@drax/dynamic-share'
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

it.each(['enum', 'array.enum'] as const)('clears only the corrected nested %s options error', async type => {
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
       ({name, label: name, type, options: []})))},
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

it.each([true, false])('protects published fields with hasRecords=%s', async hasRecords => {
  setActivePinia(createPinia())
  const i18n = createI18n({legacy: false, locale: 'es', missingWarn: false, messages: DynamicEntityI18n})
  const wrapper = mount(DynamicFieldEditor, {
    props: {entityName: 'DynamicEntity', published: true, uniqueLocked: true, hasRecords,
      modelValue: reactive([{name: 'code', label: 'Code', type: 'string', required: true}])},
    global: {
      plugins: [i18n],
      config: {warnHandler: () => {}},
      stubs: {
        'v-btn': {template: '<button />'},
        'v-checkbox': {template: '<input type="checkbox" />'},
        'v-select': {template: '<input />'},
        'v-switch': {template: '<input />'},
        'v-text-field': {template: '<input />'},
      },
    },
  })
  const input = (label: string) => wrapper.get(`input[label="${label}"]`).element as HTMLInputElement
  const values = () => wrapper.findAll<HTMLInputElement>('input[label="Valor por defecto"], input[type="number"]')
  const remove = wrapper.get('button[icon="mdi-trash-can-outline"]')
  expect(remove.attributes('disabled')).toBeDefined()
  await remove.trigger('click')
  expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  expect(input('Obligatorio').disabled).toBe(hasRecords)
  for (const label of ['Nombre del campo', 'Tipo', 'Indexar', 'Único']) {
    expect(input(label).disabled).toBe(true)
  }
  for (const label of ['Nombre visible', 'Búsqueda', 'Filtro', 'Mostrar como columna']) {
    expect(input(label).disabled || input(label).readOnly).toBe(false)
  }
  expect(values().map(input => input.element.disabled)).toEqual([hasRecords, hasRecords, hasRecords])
  await wrapper.get('button[prepend-icon="mdi-plus"]').trigger('click')
  const [fields] = wrapper.emitted('update:modelValue')![0]
  await wrapper.setProps({modelValue: reactive(fields)})
  expect(input('Obligatorio').disabled).toBe(hasRecords)
  expect(input('Nombre del campo').disabled).toBe(false)
  expect(input('Tipo').disabled).toBe(false)
  expect(values().every(input => !input.element.disabled)).toBe(true)
  await wrapper.findAll('.field-editor__select')[0].trigger('click')
  expect(input('Nombre del campo').disabled).toBe(true)
  const buttons = wrapper.findAll<HTMLButtonElement>('button[icon="mdi-trash-can-outline"]')
  expect(buttons.map(button => button.element.disabled)).toEqual([true, false])
  await buttons[1].trigger('click')
  expect(wrapper.emitted('update:modelValue')![1]).toEqual([[fields[0]]])
  wrapper.unmount()
})

function mountDefaultEditor(field: DynamicField) {
  setActivePinia(createPinia())
  const i18n = createI18n({legacy: false, locale: 'es', missingWarn: false, messages: DynamicEntityI18n})
  return mount(DynamicFieldEditor, {
    props: {entityName: 'DynamicEntity', modelValue: [field]},
    global: {
      plugins: [i18n],
      config: {warnHandler: () => {}},
      stubs: {
        'v-text-field': {
          props: ['modelValue'],
          emits: ['update:modelValue'],
          template: '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
        },
      },
    },
  })
}

it.each<[DynamicField['type'], string]>([
  ['string', '"Maria"'],
  ['longString', 'Ella dijo "hola"'],
  ['number', 'texto plano'],
  ['number', '42'],
  ['array.string', '[texto sin comillas]'],
])('saves and reopens the %s default %j as literal text', async (type, input) => {
  const field = reactive<DynamicField>({name: 'name', label: 'Nombre', type,
    required: false, column: false, searchable: false, filterable: false, sortable: false, groupable: false})
  const wrapper = mountDefaultEditor(field)
  const selector = 'input[label="Valor por defecto"]'

  await wrapper.get(selector).setValue(input)
  expect(field.default).toBe(input)
  expect(wrapper.find('v-alert').exists()).toBe(false)
  wrapper.unmount()

  const reopened = mountDefaultEditor(field)
  expect(reopened.get<HTMLInputElement>(selector).element.value).toBe(input)
  reopened.unmount()
})

it('clears a previously saved text default when the input is erased', async () => {
  const field = reactive<DynamicField>({name: 'name', label: 'Nombre', type: 'string', default: 'Maria'})
  const wrapper = mountDefaultEditor(field)

  await wrapper.get('input[label="Valor por defecto"]').setValue('')
  expect(field.default).toBeUndefined()
  wrapper.unmount()
})

it('displays previously saved typed defaults', () => {
  const field = reactive<DynamicField>({name: 'age', label: 'Edad', type: 'number', default: 21})
  const wrapper = mountDefaultEditor(field)
  expect(wrapper.get<HTMLInputElement>('input[label="Valor por defecto"]').element.value).toBe('21')
  wrapper.unmount()
})

it('highlights the name and label errors independently', async () => {
  const field = reactive<DynamicField>({
    name: '', label: '', type: 'string', required: false,
    column: true, searchable: false, filterable: false, sortable: false, groupable: false,
  })
  const wrapper = mountDefaultEditor(field)
  useCrudStore('DynamicEntity').setInputErrors({
    'fields.0.name': ['validation.dynamic_field_name'],
    'fields.0.label': ['validation.required'],
  })
  await wrapper.vm.$nextTick()
  const name = wrapper.get('input[label="Nombre del campo"]')
  const label = wrapper.get('input[label="Nombre visible"]')
  expect(name.attributes('error')).toBe('true')
  expect(label.attributes('error')).toBe('true')

  await name.setValue('contacto')
  expect(name.attributes('error')).toBe('false')
  expect(label.attributes('error')).toBe('true')
  await label.setValue('Contacto')
  expect(label.attributes('error')).toBe('false')
  wrapper.unmount()
})

it('hides the default input for an object list but shows it for its subfield', () => {
  const field: DynamicField = {
    name: 'contacts', label: 'Contactos', type: 'array.object', required: false,
    column: false, searchable: false, filterable: false, sortable: false, groupable: false,
  }
  const wrapper = mountDefaultEditor({
    ...field,
    default: [{name: 'Ana'}],
    fields: [{...field, name: 'name', label: 'Nombre', type: 'string', default: 'María'}],
  })
  const inputs = wrapper.findAll<HTMLInputElement>('input[label="Valor por defecto"]')
  expect(inputs.map(input => input.element.value)).toEqual(['María'])
  wrapper.unmount()
})

it('keeps archived fields compatible while allowing their values to change', async () => {
  setActivePinia(createPinia())
  const i18n = createI18n({legacy: false, locale: 'es', missingWarn: false, messages: DynamicEntityI18n})
  const field = (name: string, required: boolean) => ({name, label: name, type: 'string', required})
  const wrapper = mount(DynamicFieldEditor, {
    props: {entityName: 'DynamicEntity', published: true, archived: true, uniqueLocked: true, hasRecords: false,
      modelValue: reactive([field('code', true), field('notes', false)])},
    global: {
      plugins: [i18n],
      config: {warnHandler: () => {}},
      stubs: {
        'v-btn': {template: '<button />'},
        'v-select': {template: '<input />'},
        'v-switch': {template: '<input />'},
        'v-text-field': {template: '<input />'},
      },
    },
  })
  const disabled = (label: string) => wrapper.get<HTMLInputElement>(`input[label="${label}"]`).element.disabled
  const select = (index: number) => wrapper.findAll('.field-editor__select')[index].trigger('click')
  for (const label of ['Nombre del campo', 'Tipo']) expect(disabled(label)).toBe(true)
  expect(disabled('Valor por defecto')).toBe(false)
  expect(wrapper.findAll<HTMLButtonElement>('button[icon="mdi-trash-can-outline"]').map(button => button.element.disabled)).toEqual([true, true])
  expect(disabled('Obligatorio')).toBe(false)
  wrapper.props('modelValue')[0].required = false
  await wrapper.vm.$nextTick()
  expect(disabled('Obligatorio')).toBe(false)
  await select(1)
  expect(disabled('Obligatorio')).toBe(true)
  await wrapper.get('button[prepend-icon="mdi-plus"]').trigger('click')
  await wrapper.setProps({modelValue: reactive(wrapper.emitted('update:modelValue')![0][0] as DynamicField[])})
  await select(2)
  expect(disabled('Nombre del campo')).toBe(false)
  expect(disabled('Obligatorio')).toBe(true)
  wrapper.unmount()
})

it.each([['abc', false], ['5', true]])('locks the default %s of a populated field: %s', (value, locked) => {
  setActivePinia(createPinia())
  const i18n = createI18n({legacy: false, locale: 'es', missingWarn: false, messages: DynamicEntityI18n})
  const wrapper = mount(DynamicFieldEditor, {
    props: {entityName: 'DynamicEntity', published: true, hasRecords: true,
      modelValue: reactive([{name: 'age', label: 'Edad', type: 'number', default: value}])},
    global: {plugins: [i18n], config: {warnHandler: () => {}}, stubs: {'v-text-field': {template: '<input />'}}},
  })
  expect(wrapper.get<HTMLInputElement>('input[label="Valor por defecto"]').element.disabled).toBe(locked)
  wrapper.unmount()
})
