<script setup lang="ts">
import {getActivePinia} from 'pinia'
import {computed, onUnmounted} from 'vue'
import {useI18n} from 'vue-i18n'
import {isDynamicDate, parseDynamicDate, formatDynamicFieldValue} from '@drax/dynamic-share'
import type {DynamicField} from '@drax/dynamic-share'
import {Crud, useCrudStore} from '@drax/crud-vue'
import type {DynamicEntityRecordCrud} from '../cruds/DynamicEntityRecordCrud'
import DynamicEntityApiDialog from './DynamicEntityApiDialog.vue'
import DynamicRecordFiles from './DynamicRecordFiles.vue'
import DynamicRecordGrouping from './DynamicRecordGrouping.vue'

const props = defineProps<{entity: DynamicEntityRecordCrud}>()
const store = useCrudStore(props.entity.name)
const {t, te} = useI18n()
const duplicateFields = computed(() => Object.entries(store.inputErrors ?? {})
  .filter(([, reasons]) => Array.isArray(reasons) && reasons.includes('validation.dynamic_record_unique'))
  .map(([field]) => field))
function dateFields(fields: DynamicField[], prefix = ''): [string, DynamicField][] {
  return fields.flatMap(field => {
    const path = prefix + field.name
    return isDynamicDate(field.type) ? [[path, field]] : dateFields(field.fields ?? [], path + '.')
  })
}

const temporalFields = computed(() => dateFields(props.entity.metadata.fields))
const readonly = computed(() => store.operation === 'view' || store.operation === 'delete')
function dateInput(field: DynamicField, value: unknown) {
  const date = parseDynamicDate(value, field.dateFormat)
  if (!date) return ''
  return field.type === 'date' ? date.toISOString().slice(0, 10) : date.toISOString().slice(0, -1)
}

function datePayload(field: DynamicField, value: string | null) {
  if (!value) return null
  return field.type === 'datetime' ? value + 'Z' : value
}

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
    <template v-for="[path, field] in temporalFields" :key="path" #[`field.${path}`]="{modelValue, setValue}">
      <v-text-field :model-value="readonly ? String(formatDynamicFieldValue(field, modelValue) ?? '') : dateInput(field, modelValue)"
                    :type="readonly ? 'text' : field.type === 'datetime' ? 'datetime-local' : 'date'"
                    :step="field.type === 'datetime' ? '0.001' : undefined"
                    :readonly="readonly" :label="field.label"
                    :error-messages="store.getFieldInputErrors(path).map((error: string) => te(error) ? t(error) : error)"
                    :hint="!readonly && field.type === 'datetime' ? 'UTC' : undefined"
                    :rules="[(value: string) => !field.required || !!value || t('validation.required')]"
                    @update:model-value="setValue(datePayload(field, $event))" />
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
