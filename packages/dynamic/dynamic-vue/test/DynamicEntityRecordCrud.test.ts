import {expect, it, vi} from 'vitest'
import {expandRangeFilters} from '@drax/crud-vue/src/helpers/CrudRangeFilters'
import {DynamicEntityRecordCrud} from '../src/cruds/DynamicEntityRecordCrud'

vi.mock('@drax/crud-vue', () => import('@drax/crud-vue/src/cruds/EntityCrud'))

it.each([0, 32])('sends the age filter for %s in the records request', async age => {
  const entity = new DynamicEntityRecordCrud({
    identifier: 'personas',
    label: 'Personas',
    tenantSlug: 'global',
    permissions: {view: true, create: false, update: false, delete: false},
    fields: [{
      name: 'edad', label: 'Edad', type: 'number', required: false,
      column: true, filterable: true, searchable: false, sortable: false, groupable: false,
    }],
  }, 'test', 'Invalid value')
  const get = vi.fn()
  entity.provider.httpClient = {...entity.provider.httpClient, get}
  const filters = entity.formFilters
  filters[0].value = age

  await entity.provider.paginate({filters: expandRangeFilters(filters)})

  expect(get).toHaveBeenCalledWith('/api/dynamic-entities/global/personas/records', {
    params: expect.objectContaining({filters: `edad;eq;${age}`}),
  })
})
