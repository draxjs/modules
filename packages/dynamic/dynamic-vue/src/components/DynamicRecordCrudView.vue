<script setup lang="ts">
import {getActivePinia} from 'pinia'
import {computed, mergeProps, onUnmounted, ref} from 'vue'
import {useI18n} from 'vue-i18n'
import {isDynamicDate, parseDynamicDate, formatDynamicFieldValue} from '@drax/dynamic-share'
import type {DynamicField} from '@drax/dynamic-share'
import {Crud, crudButtonsConfig, useCrud, useCrudStore} from '@drax/crud-vue'
import type {DynamicEntityRecordCrud} from '../cruds/DynamicEntityRecordCrud'
import DynamicEntityApiDialog from './DynamicEntityApiDialog.vue'
import DynamicRecordFiles from './DynamicRecordFiles.vue'
import DynamicRecordGrouping from './DynamicRecordGrouping.vue'

const props = defineProps<{entity: DynamicEntityRecordCrud}>()
const store = useCrudStore(props.entity.name)
const {doPaginate} = useCrud(props.entity)
const {t, te} = useI18n()
const toolbarButtonStyle = crudButtonsConfig.defaults
const deleteAllDialog = ref(false)
const deletingRecords = ref(false)
const deleteAllFailed = ref(false)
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
const readonlyMode = computed(() => store.operation === 'view' || store.operation === 'delete')
function dateInput(field: DynamicField, value: unknown) {
  const date = parseDynamicDate(value, field.dateFormat)
  if (!date) return ''
  return field.type === 'date' ? date.toISOString().slice(0, 10) : date.toISOString().slice(0, -1)
}

function datePayload(field: DynamicField, value: string | null) {
  if (!value) return null
  return field.type === 'datetime' ? value + 'Z' : value
}

async function deleteAllRecords() {
  if (deletingRecords.value || !props.entity.metadata.permissions.deleteAll) return
  deletingRecords.value = true
  deleteAllFailed.value = false
  try {
    const {deletedCount} = await props.entity.provider.deleteAll()
    await doPaginate()
    deleteAllDialog.value = false
    store.showMessage(t('dynamicentity.deleteAll.success', deletedCount))
  } catch {
    deleteAllFailed.value = true
  } finally {
    deletingRecords.value = false
  }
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
  <crud class="dynamic-record-crud" :entity="entity">
    <template #toolbar-left>
      <header class="record-heading px-4">
        <h1 class="text-h5">{{ entity.metadata.label }}</h1>
        <p v-if="entity.metadata.description?.trim()" class="text-body-2 text-pre-wrap">
          {{ entity.metadata.description }}
        </p>
      </header>
    </template>
    <template #toolbar>
      <dynamic-entity-api-dialog :tenant-slug="entity.metadata.tenantSlug" :identifier="entity.metadata.identifier" :label="entity.metadata.label"
                                 :fields="entity.metadata.fields" />
      <dynamic-record-grouping v-if="entity.groupingFields.length" :entity="entity" />
      <v-dialog v-if="entity.metadata.permissions.deleteAll" v-model="deleteAllDialog" max-width="480"
                :persistent="deletingRecords" @after-leave="deleteAllFailed = false">
        <template #activator="{props: activatorProps}">
          <v-tooltip location="top" :text="t('dynamicentity.deleteAll.title')">
            <template #activator="{props: tooltipProps}">
              <v-btn v-bind="mergeProps(tooltipProps, activatorProps)" class="mr-1" icon="mdi-delete-sweep-outline"
                     :aria-label="t('dynamicentity.deleteAll.title')" :variant="toolbarButtonStyle.variant ?? 'text'"
                     :rounded="toolbarButtonStyle.rounded" :color="toolbarButtonStyle.color" :disabled="store.loading" />
            </template>
          </v-tooltip>
        </template>
        <v-card :title="t('dynamicentity.deleteAll.title')">
          <v-card-text>
            {{ t('dynamicentity.deleteAll.confirm', {entity: entity.metadata.label}) }}
            <v-alert v-if="deleteAllFailed" type="error" class="mt-3">
              {{ t('dynamicentity.requestError') }}
            </v-alert>
          </v-card-text>
          <v-card-actions>
            <v-spacer />
            <v-btn :disabled="deletingRecords" @click="deleteAllDialog = false">{{ t('action.cancel') }}</v-btn>
            <v-btn color="error" variant="flat" :loading="deletingRecords" @click="deleteAllRecords">
              {{ t('dynamicentity.deleteAll.title') }}
            </v-btn>
          </v-card-actions>
        </v-card>
      </v-dialog>
    </template>
    <template v-for="[path, field] in temporalFields" :key="path" #[`field.${path}`]="{modelValue, setValue}">
      <v-text-field :model-value="readonlyMode ? String(formatDynamicFieldValue(field, modelValue) ?? '') : dateInput(field, modelValue)"
                    :type="readonlyMode ? 'text' : field.type === 'datetime' ? 'datetime-local' : 'date'"
                    :step="field.type === 'datetime' ? '0.001' : undefined"
                    :readonly="readonlyMode" :label="field.label"
                    :error-messages="store.getFieldInputErrors(path).map((error: string) => te(error) ? t(error) : error)"
                    :hint="!readonlyMode && field.type === 'datetime' ? 'UTC' : undefined"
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
.dynamic-record-crud :deep(#crud-list-table-title),
.dynamic-record-crud :deep(#crud-list-table-title + .v-spacer) {
  display: none;
}

.dynamic-record-crud :deep(#crud-list-table-toolbar) {
  container-type: inline-size;
}

.dynamic-record-crud :deep(#crud-list-table-toolbar .v-toolbar__content) {
  height: auto !important;
  min-height: 64px;
  padding-block: 8px;
  flex-wrap: wrap;
  justify-content: flex-end;
  row-gap: 8px;
}

.record-heading {
  flex: 1 1 0;
  min-width: 0;
  overflow-wrap: anywhere;
}

@container (max-width: 44rem) {
  .record-heading {
    flex-basis: 100%;
  }
}
</style>
