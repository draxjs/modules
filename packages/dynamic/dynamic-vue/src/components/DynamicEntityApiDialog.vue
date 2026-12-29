<script setup lang="ts">
import {computed, ref, useId} from 'vue'
import {HttpRestClientFactory} from '@drax/common-front'
import {useCrudButtonConfig} from '@drax/crud-vue'
import {useI18n} from 'vue-i18n'
import {dynamicEntityApiPath, dynamicFieldPaths, isDynamicDate, dynamicFieldTypes, resolveDynamicFieldDefault} from '@drax/dynamic-share'

import type {DynamicField} from '@drax/dynamic-share'

const props = defineProps<{
  tenantSlug: string
  identifier: string
  label: string
  fields: DynamicField[]
  status?: 'draft' | 'published' | 'archived'
}>()
const {t} = useI18n()
const bodyPanelId = useId()
const activeBody = ref<string>()
const copyStatus = ref<'copied' | 'copyFailed'>()
const client = HttpRestClientFactory.getInstance()

function apiUrl(path: string) {
  return new URL(client.baseUrl + path, window.location.origin).href
}

async function copyText(value: string, event: MouseEvent) {
  const button = event.currentTarget as HTMLElement
  copyStatus.value = undefined
  try {
    if (!navigator.clipboard) throw new Error('Clipboard unavailable')
    await navigator.clipboard.writeText(value)
    copyStatus.value = 'copied'
  } catch {
    const target = button.closest('.v-card') ?? document.body
    const input = document.createElement('textarea')
    input.value = value
    input.readOnly = true
    input.style.cssText = 'position:fixed;inset:0 auto auto 0;opacity:0;pointer-events:none'
    target.append(input)
    try {
      input.select()
      copyStatus.value = document.execCommand('copy') ? 'copied' : 'copyFailed'
    } catch {
      copyStatus.value = 'copyFailed'
    } finally {
      input.remove()
      button.focus()
    }
  }
}

function exampleObject(fields: DynamicField[], values: Record<string, unknown> = {}): Record<string, unknown> {
  return Object.fromEntries(fields.map(field => {
    const value = Object.prototype.hasOwnProperty.call(values, field.name) ? values[field.name] : resolveDynamicFieldDefault(field)
    if (value === null) return [field.name, null]
    if (field.type === 'object') {
      return [field.name, exampleObject(field.fields ?? [], value as Record<string, unknown> | undefined)]
    }
    if (field.type === 'array.object') {
      const items = Array.isArray(value) ? value : [{}]
      return [field.name, items.map(item => exampleObject(field.fields ?? [], item))]
    }
    const empty = field.type.startsWith('array.') ? [] : ['string', 'longString'].includes(field.type) ? '' : null
    return [field.name, value === undefined ? empty : value]
  }))
}

const bodyExample = computed(() => {
  const record = exampleObject(props.fields)
  return {record: JSON.stringify(record, null, 2), import: JSON.stringify([record], null, 2)}
})

function resetDialog() {
  section.value = 'operations'
  activeBody.value = undefined
  copyStatus.value = undefined
}
const open = ref(false)
const buttonConfig = useCrudButtonConfig('viewJson')
const section = ref<'operations' | 'query' | 'body'>('operations')
const filterRules = ['filterAnd', 'filterOr', 'groupAnd', 'filterList', 'filterEmpty', 'filterEncode'] as const
const sortRules = ['sortPath', 'sortDirection', 'sortDefault', 'sortRoutes', 'filterRoutes'] as const
const bodyRules = ['bodyJson', 'bodyObject', 'bodyArray', 'bodyNull'] as const
const entityPath = computed(() => dynamicEntityApiPath(props.tenantSlug, props.identifier))
function bodyFields(fields: DynamicField[], prefix = ''): {path: string; field: DynamicField; nested: boolean; defaultValue: unknown}[] {
  return fields.flatMap(field => {
    const path = prefix + field.name
    const childrenPrefix = path + (field.type === 'array.object' ? '[].' : '.')
    return [{path, field, nested: Boolean(prefix), defaultValue: resolveDynamicFieldDefault(field)},
      ...bodyFields(field.fields ?? [], childrenPrefix)]
  })
}

const bodyRows = computed(() => bodyFields(props.fields))
const hasDates = computed(() => bodyRows.value.some(({field}) => isDynamicDate(field.type)))
const idOperators = ['eq', 'ne', 'in', 'nin']
const queryFields = computed(() => [
  {path: '_id', operators: idOperators, sortable: true},
  ...dynamicFieldPaths(props.fields).filter(([, field]) => field.filterable || field.sortable)
    .map(([path, field]) => ({
      path,
      operators: field.filterable ? dynamicFieldTypes[field.type].operators : [],
      sortable: field.sortable,
    })),
])
const sortField = computed(() => queryFields.value.find(field => field.path !== '_id' && field.sortable)?.path ?? '_id')
const firstId = '507f1f77bcf86cd799439011'
const secondId = '507f1f77bcf86cd799439012'
const filtersExample = `_id;eq;${firstId};ids|_id;eq;${secondId};ids`
const queryExample = computed(() => new URLSearchParams({
  filters: filtersExample, orderBy: sortField.value, order: 'desc',
}).toString())
const viewPermission = 'dynamicentityrecord:view'
const createPermission = 'dynamicentityrecord:create'
const updatePermission = 'dynamicentityrecord:update'
const endpoints = [
  {method: 'GET', suffix: '/metadata', action: 'metadata', permission: viewPermission},
  {method: 'GET', suffix: '/records', action: 'paginate', permission: viewPermission, query: '?page=1&limit=10'},
  {method: 'POST', suffix: '/records', action: 'create', permission: createPermission, body: 'record'},
  {method: 'GET', suffix: '/records/:id', action: 'read', permission: viewPermission},
  {method: 'PUT', suffix: '/records/:id', action: 'replace', permission: updatePermission, body: 'record'},
  {method: 'PATCH', suffix: '/records/:id', action: 'update', permission: updatePermission, body: 'record'},
  {method: 'DELETE', suffix: '/records/:id', action: 'delete', permission: 'dynamicentityrecord:delete'},
  {method: 'GET', suffix: '/records/ids/:ids', action: 'ids', permission: viewPermission},
  {method: 'GET', suffix: '/records/find', action: 'find', permission: viewPermission, query: '?limit=10'},
  {method: 'GET', suffix: '/records/find-one', action: 'findOne', permission: viewPermission},
  {method: 'GET', suffix: '/records/find-by/:field/:value', action: 'findBy', permission: viewPermission},
  {method: 'GET', suffix: '/records/find-one-by/:field/:value', action: 'findOneBy', permission: viewPermission},
  {method: 'GET', suffix: '/records/search', action: 'search', permission: viewPermission, query: '?search=texto'},
  {method: 'GET', suffix: '/records/all', action: 'all', permission: viewPermission},
  {method: 'DELETE', suffix: '/records/all', action: 'deleteAll', permission: 'dynamicentityrecord:deleteAll'},
  {method: 'GET', suffix: '/records/group-by', action: 'group', permission: viewPermission, query: '?fields=campo&dateFormat=day'},
  {method: 'GET', suffix: '/records/export', action: 'export', permission: viewPermission, query: '?format=CSV'},
  {method: 'POST', suffix: '/records/import', action: 'import', permission: createPermission, query: '?format=JSON', body: 'import'},
  {method: 'GET', suffix: '/records/files/:fileId', action: 'download'},
] as const
</script>

<template>
  <v-dialog v-model="open" max-width="1120" scrollable @after-leave="resetDialog">
    <template #activator="{props: activatorProps}">
      <v-tooltip location="top" :text="t('dynamicentity.api.button')">
        <template #activator="{props: tooltipProps}">
          <v-btn v-bind="{...tooltipProps, ...activatorProps}" class="mr-1" icon="mdi-api"
                 :aria-label="t('dynamicentity.api.button')" :variant="buttonConfig.variant"
                 :rounded="buttonConfig.rounded" :color="buttonConfig.color" />
        </template>
      </v-tooltip>
    </template>
    <v-card :title="t('dynamicentity.api.title', {entity: label})">
      <v-tabs v-model="section" color="primary" class="px-2 flex-shrink-0" :aria-label="t('dynamicentity.api.sections')">
        <v-tab value="operations">{{ t('dynamicentity.api.operationMenu') }}</v-tab>
        <v-tab value="query">{{ t('dynamicentity.api.queryMenu') }}</v-tab>
        <v-tab value="body">{{ t('dynamicentity.api.bodyMenu') }}</v-tab>
      </v-tabs>
      <v-divider />
      <v-card-text :key="section" class="pa-4 pa-md-6">
        <v-alert v-if="status && status !== 'published'" type="info" density="compact" class="mb-4">
          {{ t('dynamicentity.api.unpublished') }}
        </v-alert>

        <section v-if="section === 'operations'">
          <v-card variant="tonal" :title="t('dynamicentity.api.authTitle')" class="mb-4">
            <v-card-text>
              <ul class="ps-5 d-flex flex-column ga-2">
                <li>{{ t('dynamicentity.api.authHeader') }} <code>Authorization: Bearer &lt;token&gt;</code></li>
                <li>{{ t('dynamicentity.api.authScope') }}</li>
                <li>{{ t('dynamicentity.api.authPermission') }}</li>
              </ul>
            </v-card-text>
          </v-card>
          <v-row dense>
            <v-col v-for="endpoint in endpoints" :key="endpoint.action" cols="12" md="6">
              <v-card variant="outlined" height="100%">
                <v-card-title class="d-flex align-center ga-3">
                  <v-chip size="small" label :color="endpoint.method === 'GET' ? 'primary' : endpoint.method === 'DELETE' ? 'error' : 'secondary'">
                    {{ endpoint.method }}
                  </v-chip>
                  <span class="text-subtitle-1 font-weight-bold">{{ t('dynamicentity.api.names.' + endpoint.action) }}</span>
                </v-card-title>
                <v-card-text class="pt-1">
                  <code class="d-block text-break">{{ entityPath + endpoint.suffix }}</code>
                  <code v-if="'query' in endpoint" class="d-block text-medium-emphasis text-break">{{ endpoint.query }}</code>
                  <p class="my-3">{{ t('dynamicentity.api.actions.' + endpoint.action) }}</p>
                  <div class="text-caption text-medium-emphasis">
                    {{ t('dynamicentity.api.permission') }}
                    <code v-if="'permission' in endpoint" class="d-block">{{ endpoint.permission }}</code>
                    <div v-else>{{ t('dynamicentity.api.filePermission') }}</div>
                  </div>
                </v-card-text>
                <v-card-actions class="flex-wrap">
                  <v-btn prepend-icon="mdi-content-copy" size="small"
                         @click="copyText(apiUrl(entityPath + endpoint.suffix + ('query' in endpoint ? endpoint.query : '')), $event)">
                    {{ t('dynamicentity.api.copyUrl') }}
                  </v-btn>
                  <v-btn v-if="'body' in endpoint" prepend-icon="mdi-code-json" size="small"
                         :aria-expanded="activeBody === endpoint.action" :aria-controls="bodyPanelId + '-' + endpoint.action"
                         @click="activeBody = activeBody === endpoint.action ? undefined : endpoint.action">
                    {{ t('dynamicentity.api.showBody') }}
                  </v-btn>
                </v-card-actions>
                <v-card-text v-if="'body' in endpoint && activeBody === endpoint.action"
                             :id="bodyPanelId + '-' + endpoint.action" class="pt-0">
                  <p class="mb-2">{{ t('dynamicentity.api.bodyPlaceholder') }}</p>
                  <v-sheet rounded class="bg-surface-light pa-3">
                    <pre class="overflow-auto"><code>{{ bodyExample[endpoint.body] }}</code></pre>
                  </v-sheet>
                  <v-btn class="mt-2" prepend-icon="mdi-content-copy" size="small" variant="text"
                         @click="copyText(bodyExample[endpoint.body], $event)">
                    {{ t('dynamicentity.api.copyJson') }}
                  </v-btn>
                </v-card-text>
              </v-card>
            </v-col>
          </v-row>
        </section>

        <section v-else-if="section === 'query'" :aria-label="t('dynamicentity.api.queryTitle')">
          <v-row dense>
            <v-col cols="12" md="6">
              <v-card variant="outlined" height="100%" title="filters">
                <v-card-text>
                  <code class="d-block mb-3">field;operator;value[;orGroup]</code>
                  <ul class="ps-5 d-flex flex-column ga-2">
                    <li>{{ t('dynamicentity.api.filters') }} <code>|</code></li>
                    <li v-for="rule in filterRules" :key="rule">{{ t('dynamicentity.api.' + rule) }}</li>
                  </ul>
                </v-card-text>
              </v-card>
            </v-col>
            <v-col cols="12" md="6">
              <v-card variant="outlined" height="100%" title="orderBy · order">
                <v-card-text>
                  <ul class="ps-5 d-flex flex-column ga-2">
                    <li v-for="rule in sortRules" :key="rule">{{ t('dynamicentity.api.' + rule) }}</li>
                  </ul>
                </v-card-text>
              </v-card>
            </v-col>
          </v-row>
          <v-card variant="tonal" class="my-4" :title="t('dynamicentity.api.queryExample')">
            <v-card-text class="pt-1">
              <code class="d-block mb-3 text-break">{{ filtersExample }}</code>
              <code class="d-block text-break">GET {{ entityPath }}/records?{{ queryExample }}</code>
              <v-btn prepend-icon="mdi-content-copy" size="small" variant="text" class="mt-2"
                     @click="copyText(apiUrl(entityPath + '/records?' + queryExample), $event)">
                {{ t('dynamicentity.api.copyUrl') }}
              </v-btn>
            </v-card-text>
          </v-card>
          <v-card variant="outlined" :title="t('dynamicentity.api.queryFields')">
            <v-table density="compact">
              <thead><tr>
                <th>{{ t('dynamicentity.api.attribute') }}</th>
                <th>{{ t('dynamicentity.api.filterOperators') }}</th>
                <th>orderBy</th>
              </tr></thead>
              <tbody>
                <tr v-for="field in queryFields" :key="field.path">
                  <td><code>{{ field.path }}</code></td>
                  <td><code v-if="field.operators.length">{{ field.operators.join(', ') }}</code><span v-else>—</span></td>
                  <td>{{ t(field.sortable ? 'dynamicentity.api.sortable' : 'dynamicentity.api.unsortable') }}</td>
                </tr>
              </tbody>
            </v-table>
          </v-card>
        </section>

        <section v-else :aria-label="t('dynamicentity.api.bodyTitle')">
          <v-card variant="outlined" :title="t('dynamicentity.api.bodyTitle')">
            <v-card-text>
              <ul class="ps-5 d-flex flex-column ga-2">
                <li v-for="rule in bodyRules" :key="rule">
                  {{ t('dynamicentity.api.' + rule) }} <code v-if="rule === 'bodyJson'">application/json</code>
                </li>
                <li v-if="hasDates">{{ t('dynamicentity.api.bodyDates') }}</li>
              </ul>
            </v-card-text>
            <v-table v-if="bodyRows.length" density="compact">
              <thead><tr>
                <th>{{ t('dynamicentity.api.attribute') }}</th>
                <th>{{ t('dynamicentity.field.type') }}</th>
                <th>POST</th>
                <th>PUT</th>
                <th>PATCH</th>
              </tr></thead>
              <tbody>
                <tr v-for="{path, field, nested, defaultValue} in bodyRows" :key="path">
                  <td><code>{{ path }}</code><div class="text-medium-emphasis">{{ field.label }}</div></td>
                  <td>
                    <code>{{ field.type === 'longString' ? 'string' : field.type }}</code>
                    <v-chip v-if="field.unique" size="x-small" class="ms-2">{{ t('dynamicentity.field.unique') }}</v-chip>
                    <span v-if="isDynamicDate(field.type)"> · {{ t('dynamicentity.dateFormats.' + (field.dateFormat ?? 'iso')) }}</span>
                    <div v-if="field.options?.length"><code>{{ field.options.map(option => JSON.stringify(option)).join(', ') }}</code></div>
                  </td>
                  <td>
                    {{ t('dynamicentity.api.' + (field.required && defaultValue === undefined ? 'required' : 'optional')) }}
                    <div v-if="defaultValue !== undefined">
                      {{ t('dynamicentity.field.default') }} <code>{{ JSON.stringify(defaultValue) }}</code>
                    </div>
                  </td>
                  <td>{{ t('dynamicentity.api.' + (field.required ? 'required' : 'optional')) }}</td>
                  <td>{{ t('dynamicentity.api.' + (nested && field.required ? 'required' : 'optional')) }}</td>
                </tr>
              </tbody>
            </v-table>
            <v-card-text v-else><code>{}</code></v-card-text>
          </v-card>
        </section>
      </v-card-text>
      <v-card-actions>
        <span aria-live="polite" class="text-body-2 ms-2">{{ copyStatus ? t('dynamicentity.api.' + copyStatus) : '' }}</span>
        <v-spacer />
        <v-btn @click="open = false">{{ t('action.close') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
