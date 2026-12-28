<script setup lang="ts">
import {computed, nextTick, reactive, ref, useId, watch, watchEffect} from 'vue'
import {useI18n} from 'vue-i18n'
import {useCrudStore} from '@drax/crud-vue'
import {
  dynamicDateFormats, dynamicFieldTypes, hasValidDynamicOption, isDynamicDate,
  multipleOptionsRequired, supportsDynamicIndex, supportsDynamicUnique,
} from '@drax/dynamic-share'
import type {DynamicField, DynamicFieldType} from '@drax/dynamic-share'

const props = withDefaults(defineProps<{
  entityName: string
  readonly?: boolean
  depth?: number
  underArray?: boolean
  uniqueLocked?: boolean
  published?: boolean
  hasRecords?: boolean
  newFields?: WeakSet<DynamicField>
  path?: string
  defaultInputs?: WeakMap<DynamicField, string>
}>(), {
  depth: 0,
  newFields: () => reactive(new WeakSet<DynamicField>()),
  path: 'fields',
  defaultInputs: () => reactive(new WeakMap<DynamicField, string>()),
})
const fields = defineModel<DynamicField[]>({required: true})
const store = useCrudStore(props.entityName)
const {t} = useI18n()
const types = computed(() => Object.keys(dynamicFieldTypes)
  .filter(type => props.depth < 4 || !type.endsWith('object'))
  .map(value => ({value, title: typeLabel(value)})))
const options = (field: DynamicField) => field.type.endsWith('enum')
const nested = (field: DynamicField) => dynamicFieldTypes[field.type].storage === 'Object'
const length = (field: DynamicField) => ['string', 'longString', 'array.string'].includes(field.type)
const isNumber = (field: DynamicField) => dynamicFieldTypes[field.type].storage === 'Number'
const toggles = ['indexed', 'unique', 'searchable', 'filterable', 'sortable', 'groupable'] as const
const selectedField = ref<DynamicField>()
const field = computed(() => selectedField.value && fields.value.includes(selectedField.value)
  ? selectedField.value
  : fields.value[0])
const isExisting = (item: DynamicField) => props.published && !props.newFields.has(item)
const existing = computed(() => field.value && isExisting(field.value))
const valuesLocked = computed(() => existing.value && props.hasRecords)
const selectedIndex = computed(() => field.value ? fields.value.indexOf(field.value) : -1)
const editorId = useId()
const keys = new WeakMap<DynamicField, number>()
let nextKey = 0

function typeLabel(type: string) {
  return t('dynamicentity.fieldTypes.' + type)
}

function fieldKey(field: DynamicField) {
  if (!keys.has(field)) keys.set(field, nextKey++)
  return keys.get(field)
}

function hasServerError(index: number) {
  return store.hasFieldListInputErrors(`${props.path}.${index}`)
}

watch(() => store.inputErrors, (errors, previous) => {
  if (!errors || previous) return
  const index = fields.value.findIndex((_, index) => hasServerError(index))
  if (index !== -1) selectedField.value = fields.value[index]
}, {immediate: true})

const optionsPath = computed(() => `${props.path}.${selectedIndex.value}.options`)
const optionErrors = computed<string[]>(() => store.getFieldInputErrors(optionsPath.value))
const missingOptions = computed(() => optionErrors.value.includes(multipleOptionsRequired))

watchEffect(() => {
  if (!missingOptions.value || (field.value?.type === 'array.enum' && !hasValidDynamicOption(field.value.options))) return
  const remaining = optionErrors.value.filter(reason => reason !== multipleOptionsRequired)
  if (remaining.length) store.setInputErrors({...store.inputErrors, [optionsPath.value]: remaining})
  else store.clearFieldInputErrors(optionsPath.value)
})

async function add() {
  const added: DynamicField = {
    name: '', label: '', type: 'string', required: false, column: !props.underArray,
    searchable: false, filterable: false, sortable: false, groupable: false,
  }
  props.newFields.add(added)
  fields.value = [...fields.value, added]
  selectedField.value = added
  await nextTick()
  document.getElementById(`${editorId}-field-${fieldKey(reactive(added))}`)
    ?.scrollIntoView({block: 'nearest'})
  document.getElementById(`${editorId}-name`)?.focus()
}

function move(index: number, offset: number) {
  const destination = index + offset
  const reordered = [...fields.value]
  const [moved] = reordered.splice(index, 1)
  if (!moved) return
  reordered.splice(destination, 0, moved)
  selectedField.value = field.value
  fields.value = reordered
  store.reorderArrayItemInputErrors(props.path, index, destination)
}

async function remove(index: number) {
  const item = fields.value[index]
  if (!item || isExisting(item)) return
  const remaining = fields.value.filter((_, position) => position !== index)
  const next = index === selectedIndex.value ? remaining[index] ?? remaining[index - 1] : field.value
  fields.value = remaining
  selectedField.value = next
  store.removeArrayItemInputErrors(props.path, index)
  await nextTick()
  document.getElementById(next ? `${editorId}-field-${fieldKey(next)}` : `${editorId}-add`)?.focus()
}

function changeType(field: DynamicField, type: DynamicFieldType) {
  if (field.type === type) return
  field.type = type
  if (!supportsDynamicUnique(type)) field.unique = false
  if (!supportsDynamicIndex(type)) field.indexed = false
  field.dateFormat = isDynamicDate(type) ? 'iso' : undefined
  field.default = undefined
  props.defaultInputs.delete(field)
  field.options = options(field) ? [] : undefined
  field.fields = nested(field) ? [] : undefined
  field.min = field.max = field.minLength = field.maxLength = undefined
  const config = dynamicFieldTypes[type]
  field.searchable &&= config.search
  field.filterable &&= config.operators.length > 0
  field.sortable &&= config.sort
  field.groupable &&= config.group
}
function enabled(field: DynamicField, flag: typeof toggles[number]) {
  if (props.underArray) return false
  const type = dynamicFieldTypes[field.type]
  if (flag === 'unique') return !props.uniqueLocked && supportsDynamicUnique(field.type)
  if (flag === 'indexed') return !props.uniqueLocked && supportsDynamicIndex(field.type)
  if (flag === 'searchable') return type.search
  if (flag === 'filterable') return Boolean(type.operators.length)
  if (flag === 'sortable') return type.sort
  if (flag === 'groupable') return type.group && !(props.depth === 0 && field.name === 'count')
  return true
}
function defaultText(field: DynamicField) {
  const draft = props.defaultInputs.get(field)
  if (draft !== undefined) return draft
  const value = field.default
  if (value === undefined) return ''
  if (field.type === 'string' && typeof value === 'string') {
    const trimmed = value.trim()
    // Keep values that could be mistaken for a quoted string or a cleared input editable.
    if (trimmed && !trimmed.startsWith('"') && !/[\r\n]/.test(value)) return value
  }
  return JSON.stringify(value)
}
function updateDefault(field: DynamicField, value: string | null) {
  props.defaultInputs.set(field, value ?? '')
  if (!value?.trim()) {
    field.default = undefined
    return
  }
  try {
    const parsed = JSON.parse(value)
    field.default = field.type === 'string' && typeof parsed !== 'string' ? value : parsed
  } catch {
    if (field.type === 'string') field.default = value
  }
}
function hasInvalidDefaultInput(field: DynamicField) {
  const value = props.defaultInputs.get(field)
  if (field.type === 'string' || !value?.trim()) return false
  try {
    JSON.parse(value)
    return false
  } catch {
    return true
  }
}

function hasInvalidDefault(field: DynamicField): boolean {
  return hasInvalidDefaultInput(field) || Boolean(field.fields?.some(hasInvalidDefault))
}

const invalidDefault = computed(() => fields.value.some(hasInvalidDefault))
</script>

<template>
  <v-card tag="section" variant="outlined" :aria-labelledby="`${editorId}-title`" class="field-editor">
    <div class="d-flex flex-wrap align-center justify-space-between ga-3 pa-4">
      <h2 :id="`${editorId}-title`" class="d-flex align-center ga-2 text-subtitle-1 font-weight-bold">
        <v-icon icon="mdi-format-list-bulleted-square" color="primary" size="small" />
        {{ t(depth ? 'dynamicentity.fieldEditor.nested' : 'dynamicentity.field.fields') }}
      </h2>
      <v-btn v-if="!props.readonly" :id="`${editorId}-add`" prepend-icon="mdi-plus" color="primary"
             :variant="depth ? 'tonal' : 'flat'" @click="add">
        {{ t('dynamicentity.addField') }}
      </v-btn>
    </div>
    <v-divider />
    <div class="pa-4">
      <v-input v-if="depth === 0 && !props.readonly" :model-value="invalidDefault" hide-details
               :rules="[invalid => !invalid || t('dynamicentity.invalidJson')]" />
      <v-alert v-if="depth === 0 && !props.readonly && invalidDefault" class="mb-4" type="error" variant="tonal" density="compact">
        {{ t('dynamicentity.fieldEditor.invalidDefaults') }}
      </v-alert>
      <div v-if="field" class="field-editor__layout">
        <v-sheet tag="nav" border rounded="lg" class="field-editor__navigation" :aria-labelledby="`${editorId}-title`">
          <ol class="pa-1">
            <li v-for="(item, index) in fields" :key="fieldKey(item)" class="field-editor__item"
                :class="{'field-editor__item--selected': item === field}">
              <button :id="`${editorId}-field-${fieldKey(item)}`" type="button" class="field-editor__select"
                      :aria-current="item === field ? 'true' : undefined" :aria-controls="`${editorId}-panel`"
                      @click="selectedField = item">
                <span class="field-editor__position text-caption">{{ index + 1 }}</span>
                <span class="field-editor__summary">
                  <span class="d-block text-truncate text-body-2 font-weight-medium" :title="item.name">
                    {{ item.name || t('dynamicentity.fieldEditor.untitled') }}
                  </span>
                  <span class="d-block text-truncate text-caption text-medium-emphasis">
                    {{ typeLabel(item.type) }}
                  </span>
                </span>
                <v-icon v-if="hasServerError(index) || hasInvalidDefault(item)" icon="mdi-alert-circle-outline"
                        color="error" size="small" role="img" aria-hidden="false" :aria-label="t('dynamicentity.validationTitle')" />
              </button>
              <div v-if="!props.readonly" class="field-editor__actions">
                <v-btn icon="mdi-arrow-up" size="x-small" variant="text" :disabled="index === 0"
                       :title="t('dynamicentity.moveUp')" :aria-label="t('dynamicentity.moveUp')" @click="move(index, -1)" />
                <v-btn icon="mdi-arrow-down" size="x-small" variant="text" :disabled="index === fields.length - 1"
                       :title="t('dynamicentity.moveDown')" :aria-label="t('dynamicentity.moveDown')" @click="move(index, 1)" />
                <v-btn icon="mdi-trash-can-outline" size="x-small" variant="text"
                       :disabled="isExisting(item)" :color="isExisting(item) ? undefined : 'error'"
                       :title="t('action.delete')" :aria-label="t('action.delete')" @click="remove(index)" />
              </div>
            </li>
          </ol>
        </v-sheet>

        <v-sheet :id="`${editorId}-panel`" :key="fieldKey(field)" border rounded="lg" class="field-editor__panel pa-4">
          <div class="d-flex flex-wrap align-center ga-2 mb-4">
            <v-icon :icon="props.readonly ? 'mdi-form-select' : 'mdi-clipboard-edit-outline'" color="primary" size="small" />
            <h3 class="text-subtitle-1 font-weight-medium text-break">
              {{ field.label || field.name || t('dynamicentity.fieldEditor.untitled') }}
            </h3>
          </div>

          <v-defaults-provider :defaults="{
            VTextField: {variant: 'outlined', density: 'compact', hideDetails: 'auto'},
            VSelect: {variant: 'outlined', density: 'compact', hideDetails: 'auto'},
            VCombobox: {variant: 'outlined', density: 'compact', hideDetails: 'auto'},
            VSwitch: {density: 'compact', hideDetails: true, color: 'primary', inset: true},
            VCheckbox: {density: 'compact', hideDetails: true, color: 'primary'},
          }">
            <div class="field-editor__inputs">
              <v-text-field :id="`${editorId}-name`" v-model="field.name" :readonly="props.readonly" :disabled="existing"
                            :label="t('dynamicentity.field.name')" />
              <v-text-field v-model="field.label" :readonly="props.readonly" :label="t('dynamicentity.field.label')" />
              <v-select :model-value="field.type" :items="types" :readonly="props.readonly" :disabled="existing"
                        :label="t('dynamicentity.field.type')" @update:model-value="changeType(field, $event as DynamicFieldType)" />
            </div>
            <div class="d-flex flex-wrap gc-4 mt-2">
              <v-switch v-model="field.required" :disabled="published && hasRecords" :readonly="props.readonly" :label="t('dynamicentity.field.required')" />
              <v-switch v-if="!underArray" v-model="field.column" :readonly="props.readonly"
                        :label="t('dynamicentity.field.column')" />
            </div>

            <v-divider class="my-4" />
            <h4 class="text-subtitle-2 mb-3">{{ t('dynamicentity.fieldEditor.values') }}</h4>
            <v-row dense>
              <v-col cols="12" sm="6">
                <v-text-field :model-value="defaultText(field)" :readonly="props.readonly" :disabled="valuesLocked"
                              :error-messages="hasInvalidDefaultInput(field) ? [t('dynamicentity.invalidJson')] : []"
                              :label="t(field.type === 'string' ? 'dynamicentity.field.defaultText' : 'dynamicentity.field.default')"
                              @update:model-value="updateDefault(field, $event)" />
              </v-col>
              <v-col v-if="isDynamicDate(field.type)" cols="12" sm="6">
                <v-select :model-value="field.dateFormat"
                          :items="dynamicDateFormats.map(value => ({value, title: t('dynamicentity.dateFormats.' + value)}))"
                          :readonly="props.readonly" :disabled="valuesLocked" :label="t('dynamicentity.field.dateFormat')"
                          @update:model-value="field.dateFormat = $event" />
              </v-col>
              <v-col v-if="options(field)" cols="12" sm="6">
                <v-combobox v-model="field.options" :error="missingOptions" :readonly="props.readonly" :disabled="valuesLocked"
                            :label="t('dynamicentity.field.options')" multiple chips />
              </v-col>
              <template v-if="length(field) || isNumber(field)">
                <v-col v-for="bound in (length(field) ? ['minLength', 'maxLength'] as const : ['min', 'max'] as const)"
                       :key="bound" cols="12" sm="6" :md="length(field) ? 3 : undefined" xl="3">
                  <v-text-field :model-value="field[bound]" :readonly="props.readonly" :disabled="valuesLocked" type="number"
                                :label="t('dynamicentity.field.' + bound)"
                                @update:model-value="field[bound] = $event === '' || $event == null ? undefined : Number($event)" />
                </v-col>
              </template>
            </v-row>

            <template v-if="!underArray">
              <v-divider class="my-4" />
              <h4 class="text-subtitle-2 mb-1">{{ t('dynamicentity.fieldEditor.queries') }}</h4>
              <div class="d-flex flex-wrap gc-4">
                <v-checkbox v-for="flag in toggles" :key="flag" v-model="field[flag]" :disabled="!enabled(field, flag)"
                            :readonly="props.readonly" :label="t('dynamicentity.field.' + flag)" />
              </div>
            </template>
          </v-defaults-provider>

          <dynamic-field-editor v-if="nested(field) && field.fields" v-model="field.fields" class="mt-4"
                                :entity-name="entityName" :path="`${path}.${selectedIndex}.fields`" :default-inputs="defaultInputs"
                                :published="published" :has-records="hasRecords" :new-fields="newFields"
                                :depth="depth + 1" :readonly="props.readonly" :unique-locked="uniqueLocked"
                                :under-array="underArray || field.type === 'array.object'" />
        </v-sheet>
      </div>

      <div v-else class="field-editor__empty rounded-lg text-center pa-6">
        <v-icon icon="mdi-format-list-bulleted-square" size="28" color="medium-emphasis" class="mb-2" />
        <p class="text-body-2 text-medium-emphasis">{{ t('dynamicentity.fieldEditor.empty') }}</p>
      </div>
    </div>
  </v-card>
</template>

<style scoped>
.field-editor {
  container-type: inline-size;
  border-color: rgba(var(--v-border-color), var(--v-border-opacity));
}

.field-editor__layout {
  display: grid;
  gap: 16px;
  align-items: start;
  grid-template-columns: minmax(0, 1fr);
}

.field-editor__navigation {
  max-height: 18rem;
  overflow-y: auto;
  scrollbar-width: thin;
}

@container (min-width: 800px) {
  .field-editor__layout {
    grid-template-columns: minmax(260px, 29%) minmax(0, 1fr);
  }

  .field-editor__navigation {
    max-height: min(60dvh, 30rem);
  }
}

.field-editor__item {
  display: flex;
  align-items: center;
  border-radius: 6px;
  min-width: 0;
}

.field-editor__item--selected {
  background: rgba(var(--v-theme-primary), 0.10);
  box-shadow: inset 3px 0 rgb(var(--v-theme-primary));
}

.field-editor__select {
  display: flex;
  align-items: center;
  flex: 1 1 auto;
  min-width: 0;
  gap: 8px;
  padding: 8px;
  text-align: start;
  border-radius: inherit;
}

.field-editor__select:hover {
  background: rgba(var(--v-theme-on-surface), 0.05);
}

.field-editor__select:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: -2px;
}

.field-editor__position {
  display: grid;
  place-items: center;
  flex: 0 0 auto;
  min-width: 24px;
  height: 24px;
  padding-inline: 4px;
  border-radius: 999px;
  background: rgba(var(--v-theme-on-surface), 0.08);
}

.field-editor__item--selected .field-editor__position {
  color: rgb(var(--v-theme-primary));
  background: rgba(var(--v-theme-primary), 0.12);
}

.field-editor__summary {
  flex: 1 1 auto;
  min-width: 0;
}

.field-editor__actions {
  display: flex;
  flex: 0 0 auto;
  padding-inline-end: 4px;
}

.field-editor__panel {
  min-width: 0;
}

.field-editor__inputs {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr));
  gap: 8px;
}

.field-editor__empty {
  border: 1px dashed rgba(var(--v-border-color), var(--v-border-opacity));
}
</style>
