import {defineComponent, h, ref} from 'vue'
import {mount} from '@vue/test-utils'
import {beforeEach, describe, expect, it, vi} from 'vitest'
import CrudFormField from './CrudFormField.vue'
import CrudFormList from './CrudFormList.vue'

const clearFieldInputErrors = vi.fn()

vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key: string) => key,
    te: () => false,
  }),
}))

vi.mock('@drax/identity-vue', () => ({
  useAuth: () => ({
    hasPermission: () => true,
  }),
}))

vi.mock('vuetify', () => ({
  useDisplay: () => ({
    xs: ref(false),
  }),
}))

vi.mock('vuetify/labs/VDateInput', () => ({
  VDateInput: {
    name: 'VDateInput',
    props: ['modelValue'],
    emits: ['update:modelValue', 'click:clear'],
    render: () => null,
  },
}))

vi.mock('../stores/UseCrudStore', () => ({
  useCrudStore: () => ({
    clearFieldInputErrors,
    getFieldInputErrors: () => [],
    hasFieldListInputErrors: () => false,
    removeArrayItemInputErrors: vi.fn(),
    reorderArrayItemInputErrors: vi.fn(),
  }),
}))

const SlotStub = defineComponent({
  setup(_, {slots}) {
    return () => h('div', slots.default?.())
  },
})

const global = {
  stubs: {
    VBtn: SlotStub,
    VCard: SlotStub,
    VCardText: SlotStub,
    VCardTitle: SlotStub,
    VChip: SlotStub,
    VChipGroup: SlotStub,
    VCol: SlotStub,
    VCombobox: SlotStub,
    VExpansionPanel: SlotStub,
    VExpansionPanelText: SlotStub,
    VExpansionPanelTitle: SlotStub,
    VExpansionPanels: SlotStub,
    VIcon: SlotStub,
    VList: SlotStub,
    VListItem: SlotStub,
    VListItemTitle: SlotStub,
    VRow: SlotStub,
    VSelect: SlotStub,
    VSwitch: SlotStub,
    VTextField: SlotStub,
    VTextarea: SlotStub,
  },
}

const entity = {
  name: 'Task',
} as any

beforeEach(() => {
  clearFieldInputErrors.mockClear()
})

it('emits manually entered list items as numbers', () => {
  const onInput = vi.fn()
  const wrapper = mount(CrudFormField, {
    props: {
      entity,
      field: {name: 'scores', type: 'array.number', label: 'Scores', default: []},
      modelValue: [2],
      onInput,
    },
    global,
  })

  wrapper.findComponent(SlotStub).vm.$emit('update:modelValue', [2, '0', '-1.5'])
  expect(wrapper.emitted('update:modelValue')).toEqual([[[2, 0, -1.5]]])
  expect(onInput).toHaveBeenCalledWith([2, 0, -1.5])
  wrapper.unmount()
})

describe('CRUD date fields', () => {
  it.each([undefined, null, {}, false, 'invalid-date'])('passes an empty date to the picker for %s', (modelValue) => {
    const wrapper = mount(CrudFormField, {
      props: {
        entity,
        field: {name: 'date', type: 'date', label: 'Date', default: null},
        modelValue,
      },
      global,
    })

    expect(wrapper.findComponent({name: 'VDateInput'}).props('modelValue')).toBeNull()
    wrapper.unmount()
  })

  it('passes an empty date for a missing nested object field', () => {
    const wrapper = mount(CrudFormField, {
      props: {
        entity,
        field: {
          name: 'test', type: 'object', label: 'Test', default: {},
          objectFields: [{name: 'date', type: 'date', label: 'Date', default: null}],
        },
        modelValue: {},
      },
      global,
    })

    expect(wrapper.findComponent({name: 'VDateInput'}).props('modelValue')).toBeNull()
    wrapper.unmount()
  })

  it('keeps a cleared end-of-day field empty', async () => {
    const wrapper = mount(CrudFormField, {
      props: {
        entity,
        field: {name: 'date', type: 'date', label: 'Date', default: null, endOfDay: true},
        modelValue: new Date('2026-10-01T03:00:00.000Z'),
      },
      global,
    })

    wrapper.findComponent({name: 'VDateInput'}).vm.$emit('update:modelValue', null)

    expect(wrapper.emitted('update:modelValue')?.every(([value]) => value === null)).toBe(true)
    expect(wrapper.emitted('updateValue')).toHaveLength(1)
    wrapper.unmount()
  })

  it('casts saved date strings and applies end-of-day when selecting a date', () => {
    const wrapper = mount(CrudFormField, {
      props: {
        entity,
        field: {name: 'date', type: 'date', label: 'Date', default: null, endOfDay: true},
        modelValue: '2026-10-01T03:00:00.000Z',
      },
      global,
    })
    const picker = wrapper.findComponent({name: 'VDateInput'})

    expect(picker.props('modelValue')).toEqual(new Date('2026-10-01T03:00:00.000Z'))

    const selectedDate = new Date('2026-10-02T03:00:00.000Z')
    const expectedDate = new Date(selectedDate)
    expectedDate.setHours(23, 59, 59, 0)
    picker.vm.$emit('update:modelValue', selectedDate)

    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([expectedDate])
    expect(wrapper.emitted('updateValue')).toHaveLength(1)
    wrapper.unmount()
  })
})

describe('nested CRUD field slots', () => {
  it('exposes an object child with its containing object and consistent value helpers', async () => {
    const task = {type: 'initial'}
    let slotProps: any

    const wrapper = mount(CrudFormField, {
      props: {
        entity,
        field: {
          name: 'task',
          type: 'object',
          label: 'Task',
          objectFields: [
            {name: 'type', type: 'string', label: 'Type', default: ''},
          ],
        } as any,
        modelValue: task,
      },
      slots: {
        'field.task.type': (props: any) => {
          slotProps = props
          return h('button', {class: 'object-slot', onClick: () => props.setValue('updated')}, props.modelValue)
        },
      },
      global,
    })

    expect(wrapper.find('.object-slot').text()).toBe('initial')
    expect(slotProps.form).toStrictEqual(task)
    expect(slotProps.field.name).toBe('type')
    expect(slotProps.parentField.name).toBe('task')
    expect(slotProps.fieldPath).toBe('task.type')

    await wrapper.find('.object-slot').trigger('click')

    expect(task.type).toBe('updated')
    expect(wrapper.emitted('updateValue')).toHaveLength(1)
  })

  it('emits the first item when adding to a null array.object field', async () => {
    const wrapper = mount(CrudFormField, {
      props: {
        entity,
        field: {
          name: 'tasks',
          type: 'array.object',
          label: 'Tasks',
          arrayObjectUI: 'accordion',
          objectFields: [{name: 'type', type: 'string', label: 'Type', default: ''}],
        },
        modelValue: null,
      },
      global,
    })

    await wrapper.get('#crud-form-list-accordion-add-tasks').trigger('click')

    expect(wrapper.emitted('update:modelValue')).toEqual([[[{type: ''}]]])
    expect(wrapper.emitted('updateValue')).toHaveLength(1)
    wrapper.unmount()
  })

  it('exposes each array.object child with its item and current index', async () => {
    const tasks = [
      {type: 'first'},
      {type: 'second'},
    ]
    const receivedProps: any[] = []

    const wrapper = mount(CrudFormList, {
      props: {
        entity,
        field: {
          name: 'tasks',
          type: 'array.object',
          label: 'Tasks',
          arrayObjectUI: 'accordion',
          objectFields: [
            {name: 'type', type: 'string', label: 'Type', default: ''},
          ],
        } as any,
        modelValue: tasks,
      },
      slots: {
        'field.tasks.type': (props: any) => {
          receivedProps[props.index] = props
          return h('button', {
            class: `array-slot-${props.index}`,
            onClick: () => props.setValue(`updated-${props.index}`),
          }, props.modelValue)
        },
      },
      global,
    })

    expect(wrapper.find('.array-slot-0').text()).toBe('first')
    expect(wrapper.find('.array-slot-1').text()).toBe('second')
    expect(receivedProps[0].form).toStrictEqual(tasks[0])
    expect(receivedProps[1].form).toStrictEqual(tasks[1])
    expect(receivedProps[0].fieldPath).toBe('tasks.type')

    await wrapper.find('.array-slot-1').trigger('click')

    expect(tasks[1].type).toBe('updated-1')
    expect(wrapper.emitted('updateValue')).toHaveLength(1)
  })
})
