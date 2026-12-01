<script setup lang="ts">
import {getActivePinia} from 'pinia'
import {computed, onUnmounted} from 'vue'
import {useI18n} from 'vue-i18n'
import {Crud, useCrudStore} from '@drax/crud-vue'
import type {DynamicEntityRecordCrud} from '../cruds/DynamicEntityRecordCrud'
import DynamicEntityApiDialog from './DynamicEntityApiDialog.vue'
import DynamicRecordFiles from './DynamicRecordFiles.vue'
import DynamicRecordGrouping from './DynamicRecordGrouping.vue'

const props = defineProps<{entity: DynamicEntityRecordCrud}>()
const store = useCrudStore(props.entity.name)
const {t} = useI18n()
const duplicateFields = computed(() => Object.entries(store.inputErrors ?? {})
  .filter(([, reasons]) => Array.isArray(reasons) && reasons.includes('validation.dynamic_record_unique'))
  .map(([field]) => field))
const pinia = getActivePinia()
onUnmounted(() => {
  store.$dispose()
  if (pinia) delete pinia.state.value[store.$id]
  try {
    localStorage.removeItem(`crud_visible_columns_${props.entity.name.toLowerCase()}`)
  } catch {
    // Storage can be unavailable in this browser session.
  }
})
</script>

<template>
  <h1 class="text-h5 ma-3">{{ entity.metadata.label }}</h1>
  <crud class="dynamic-record-crud" :entity="entity">
    <template #toolbar>
      <dynamic-entity-api-dialog :tenant-slug="entity.metadata.tenantSlug" :identifier="entity.metadata.identifier" :label="entity.metadata.label"
                                 :fields="entity.metadata.fields" />
      <dynamic-record-grouping v-if="entity.groupingFields.length" :entity="entity" />
    </template>
    <template #tools>
      <v-alert v-if="duplicateFields.length" type="error" density="compact" class="ma-3">
        <ul class="ps-5">
          <li v-for="field in duplicateFields" :key="field">
            <strong>{{ field }}</strong> · {{ t('validation.dynamic_record_unique') }}
          </li>
        </ul>
      </v-alert>
    </template>
    <template #export-table="{exportFiles}">
      <dynamic-record-files :files="exportFiles" :provider="entity.provider" />
    </template>
    <template #import-table="{importFiles}">
      <dynamic-record-files :files="importFiles" :provider="entity.provider" report />
    </template>
  </crud>
</template>

<style scoped>
.dynamic-record-crud :deep(#crud-list-table-title) {
  display: none;
}
</style>
