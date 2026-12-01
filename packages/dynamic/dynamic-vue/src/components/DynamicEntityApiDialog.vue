<script setup lang="ts">
import {computed, ref} from 'vue'
import {useI18n} from 'vue-i18n'
import {dynamicEntityPath, dynamicRecordPermissions} from '@drax/dynamic-share'

const props = defineProps<{identifier: string; label: string; status?: 'draft' | 'published' | 'archived'}>()
const {t} = useI18n()
const open = ref(false)
const entityPath = computed(() => `${dynamicEntityPath}/${encodeURIComponent(props.identifier)}`)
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
        <p class="mb-2">{{ t('dynamicentity.api.filters') }} <code>field;operator;value[;orGroup]</code></p>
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
