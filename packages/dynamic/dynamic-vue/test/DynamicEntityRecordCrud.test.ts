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

it('includes the whole last day only in datetime ranges', () => {
  const field = {label: 'Date', required: false, column: true, filterable: true, searchable: false, sortable: false, groupable: false}
  const entity = new DynamicEntityRecordCrud({
    identifier: 'eventos', label: 'Eventos', tenantSlug: 'global',
    permissions: {view: true, create: false, update: false, delete: false},
    fields: [{...field, name: 'day', type: 'date'}, {...field, name: 'startsAt', type: 'datetime'}],
  }, 'test', 'Invalid value')
  expect(entity.filters.map(({name, operator, endOfDay}) => [name, operator, endOfDay]))
    .toEqual([['day', 'range', undefined], ['startsAt', 'range', true]])
})
