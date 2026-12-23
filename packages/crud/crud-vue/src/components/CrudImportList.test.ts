import {mount} from '@vue/test-utils'
import {createPinia, setActivePinia} from 'pinia'
import {effectScope} from 'vue'
import {expect, it, vi} from 'vitest'
import type {IEntityCrud} from '@drax/crud-share'
import {useCrud} from '../composables/UseCrud'
import CrudImportList from './CrudImportList.vue'

vi.mock('vue-router', () => ({useRouter: () => ({})}))
vi.mock('vue-i18n', () => ({useI18n: () => ({t: (key: string) => key})}))

it('shows the CSV conflict and clears its detail on the next import', async () => {
  setActivePinia(createPinia())
  const message = 'Las columnas «opcion» y «Opción» apuntan al mismo campo «opcion».'
  const upload = vi.fn()
    .mockRejectedValueOnce({error: {statusCode: 400, body: {message}}})
    .mockRejectedValueOnce(new Error('Network error'))
  const entity = {name: 'Survey', provider: {import: upload}} as unknown as IEntityCrud
  const slot = {template: '<div><slot /></div>'}
  const wrapper = mount(CrudImportList, {
    props: {entity},
    global: {stubs: {
      VCard: slot, VCardTitle: slot, VCardText: slot, VAlert: slot,
      VCardActions: slot, VSpacer: true, VBtn: true, VTable: true,
    }},
  })
  const scope = effectScope()
  const crud = scope.run(() => useCrud(entity))!
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    const file = new File(['opcion;Opción'], 'survey.csv')
    await crud.doImport(file, 'CSV')
    expect(wrapper.get('#crud-import-list-error').text()).toBe(message)
    await crud.doImport(file, 'CSV')
    expect(wrapper.get('#crud-import-list-error').text()).toBe('error.crud.import')
  } finally {
    log.mockRestore()
    scope.stop()
    wrapper.unmount()
  }
})
