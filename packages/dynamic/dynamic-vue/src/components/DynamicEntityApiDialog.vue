<script setup lang="ts">
import {computed, ref} from 'vue'
import {useI18n} from 'vue-i18n'
import {dynamicEntityPath, dynamicFieldPaths, dynamicFieldTypes, dynamicRecordPermissions} from '@drax/dynamic-share'

import type {DynamicField} from '@drax/dynamic-share'

const props = defineProps<{
  identifier: string
  label: string
  fields: DynamicField[]
  status?: 'draft' | 'published' | 'archived'
}>()
const {t} = useI18n()
const open = ref(false)
const entityPath = computed(() => `${dynamicEntityPath}/${encodeURIComponent(props.identifier)}`)
function bodyFields(fields: DynamicField[], prefix = ''): {path: string; field: DynamicField; nested: boolean}[] {
  return fields.flatMap(field => {
    const path = prefix + field.name
    const childrenPrefix = path + (field.type === 'array.object' ? '[].' : '.')
    return [{path, field, nested: Boolean(prefix)}, ...bodyFields(field.fields ?? [], childrenPrefix)]
  })
}

const bodyRows = computed(() => bodyFields(props.fields))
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
const {View, Create, Update, Delete} = dynamicRecordPermissions
const endpoints = [
  {method: 'GET', suffix: '/metadata', action: 'metadata', permission: View},
  {method: 'GET', suffix: '/records', action: 'paginate', permission: View, query: '?page=1&limit=10'},
  {method: 'POST', suffix: '/records', action: 'create', permission: Create},
  {method: 'GET', suffix: '/records/:id', action: 'read', permission: View},
  {method: 'PUT', suffix: '/records/:id', action: 'replace', permission: Update},
  {method: 'PATCH', suffix: '/records/:id', action: 'update', permission: Update},
  {method: 'DELETE', suffix: '/records/:id', action: 'delete', permission: Delete},
  {method: 'GET', suffix: '/records/ids/:ids', action: 'ids', permission: View},
  {method: 'GET', suffix: '/records/find', action: 'find', permission: View, query: '?limit=10'},
  {method: 'GET', suffix: '/records/find-one', action: 'findOne', permission: View},
  {method: 'GET', suffix: '/records/find-by/:field/:value', action: 'findBy', permission: View},
  {method: 'GET', suffix: '/records/find-one-by/:field/:value', action: 'findOneBy', permission: View},
  {method: 'GET', suffix: '/records/search', action: 'search', permission: View, query: '?search=texto'},
  {method: 'GET', suffix: '/records/all', action: 'all', permission: View},
  {method: 'GET', suffix: '/records/group-by', action: 'group', permission: View, query: '?fields=campo&dateFormat=day'},
  {method: 'GET', suffix: '/records/export', action: 'export', permission: View, query: '?format=CSV'},
  {method: 'POST', suffix: '/records/import', action: 'import', permission: Create, query: '?format=CSV'},
  {method: 'GET', suffix: '/records/files/:fileId', action: 'download'},
] as const
</script>

<template>
  <v-dialog v-model="open" max-width="1120" scrollable>
    <template #activator="{props: activatorProps}">
      <v-btn v-bind="activatorProps" prepend-icon="mdi-api" variant="text" size="small">
        {{ t('dynamicentity.api.button') }}
      </v-btn>
    </template>
    <v-card :title="t('dynamicentity.api.title', {entity: label})">
      <v-card-text>
        <v-alert v-if="status && status !== 'published'" type="info" density="compact" class="mb-4">
          {{ t('dynamicentity.api.unpublished') }}
        </v-alert>
        <p class="mb-2">{{ t('dynamicentity.api.auth') }}</p>
        <section class="my-4">
          <h3 class="text-subtitle-1 font-weight-bold">{{ t('dynamicentity.api.queryTitle') }}</h3>
          <p class="mb-2">{{ t('dynamicentity.api.filters') }} <code>field;operator;value[;orGroup]</code></p>
          <p class="mb-2">{{ t('dynamicentity.api.filterGroups') }}</p>
          <p class="mb-2">{{ t('dynamicentity.api.filterValues') }}</p>
          <p class="mb-2">{{ t('dynamicentity.api.sortHelp') }}</p>
          <p class="mb-2">{{ t('dynamicentity.api.queryRoutes') }}</p>
          <p class="mt-3"><code>{{ filtersExample }}</code></p>
          <p class="mb-3">{{ t('dynamicentity.api.queryExample') }}
            <code class="d-block text-break">GET {{ entityPath }}/records?{{ queryExample }}</code>
          </p>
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
        </section>
        <section class="my-4">
          <h3 class="text-subtitle-1 font-weight-bold">{{ t('dynamicentity.api.bodyTitle') }}</h3>
          <p class="mb-2">{{ t('dynamicentity.api.bodyJson') }} <code>application/json</code></p>
          <p class="mb-2">{{ t('dynamicentity.api.nestedBody') }}</p>
          <v-table v-if="bodyRows.length" density="compact">
            <thead><tr>
              <th>{{ t('dynamicentity.api.attribute') }}</th>
              <th>{{ t('dynamicentity.field.type') }}</th>
              <th>POST</th>
              <th>PUT</th>
              <th>PATCH</th>
            </tr></thead>
            <tbody>
              <tr v-for="{path, field, nested} in bodyRows" :key="path">
                <td><code>{{ path }}</code><div>{{ field.label }}</div></td>
                <td>
                  <code>{{ field.type === 'longString' ? 'string' : field.type }}</code>
                  <span v-if="field.type === 'date'"> · {{ t('dynamicentity.api.isoDate') }}</span>
                  <div v-if="field.options?.length"><code>{{ field.options.map(option => JSON.stringify(option)).join(', ') }}</code></div>
                </td>
                <td>
                  {{ t('dynamicentity.api.' + (field.default !== undefined ? 'optional' : field.required ? 'required' : 'optional')) }}
                  <div v-if="field.default !== undefined">
                    {{ t('dynamicentity.field.default') }} <code>{{ JSON.stringify(field.default) }}</code>
                  </div>
                </td>
                <td>{{ t('dynamicentity.api.' + (field.required ? 'required' : 'optional')) }}</td>
                <td>{{ t('dynamicentity.api.' + (nested && field.required ? 'required' : 'optional')) }}</td>
              </tr>
            </tbody>
          </v-table>
          <p v-else><code>{}</code></p>
        </section>
        <v-table density="compact">
          <thead><tr>
            <th>{{ t('dynamicentity.api.method') }}</th>
            <th>{{ t('dynamicentity.api.endpoint') }}</th>
            <th>{{ t('dynamicentity.api.usage') }}</th>
            <th>{{ t('dynamicentity.api.permission') }}</th>
          </tr></thead>
          <tbody>
            <tr v-for="endpoint in endpoints" :key="endpoint.action">
              <td><v-chip size="small" label>{{ endpoint.method }}</v-chip></td>
              <td>
                <code>{{ entityPath + endpoint.suffix }}</code>
                <div v-if="'query' in endpoint" class="text-medium-emphasis"><code>{{ endpoint.query }}</code></div>
              </td>
              <td>{{ t('dynamicentity.api.actions.' + endpoint.action) }}</td>
              <td><code v-if="'permission' in endpoint">{{ endpoint.permission }}</code>
                <span v-else>{{ t('dynamicentity.api.filePermission') }}</span></td>
            </tr>
          </tbody>
        </v-table>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn @click="open = false">{{ t('action.close') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
