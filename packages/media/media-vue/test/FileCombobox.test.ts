// @vitest-environment jsdom
import {expect, it, vi} from 'vitest'
import {mount} from '@vue/test-utils'
import FileCombobox from '../src/comboboxes/FileCombobox.vue'

vi.mock('@drax/crud-vue', () => ({
  CrudAutocomplete: {
    name: 'CrudAutocomplete',
    props: ['itemTitle', 'itemValue', 'multiple', 'chips', 'closableChips'],
    template: '<div />',
  },
}))
vi.mock('../src/cruds/FileEntityCrud', () => ({default: {instance: {name: 'File'}}}))

it('shows the filename by default', () => {
  const field = mount(FileCombobox).findComponent({name: 'CrudAutocomplete'})
  expect(field.props()).toMatchObject({itemTitle: 'filename', itemValue: '_id', multiple: false})
})

it('forwards the item and selection props', () => {
  const props = {itemTitle: 'url', itemValue: 'url', multiple: true, chips: true, closableChips: false}
  const field = mount(FileCombobox, {props}).findComponent({name: 'CrudAutocomplete'})
  expect(field.props()).toMatchObject(props)
})
