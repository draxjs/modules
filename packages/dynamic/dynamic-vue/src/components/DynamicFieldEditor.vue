<script setup lang="ts">
import {computed, ref} from 'vue'
import {useI18n} from 'vue-i18n'
import {dynamicDateFormats, dynamicFieldTypes, isDynamicDate, supportsDynamicIndex, supportsDynamicUnique} from '@drax/dynamic-share'
import type {DynamicField, DynamicFieldType} from '@drax/dynamic-share'

const props = withDefaults(defineProps<{readonly?: boolean; depth?: number; underArray?: boolean; uniqueLocked?: boolean}>(), {depth: 0})
const fields = defineModel<DynamicField[]>({required: true})
const {t} = useI18n()
const types = computed(() => Object.keys(dynamicFieldTypes).filter(type =>
  props.depth < 4 || !type.endsWith('object')))
const options = (field: DynamicField) => field.type.endsWith('enum')
const nested = (field: DynamicField) => dynamicFieldTypes[field.type].storage === 'Object'
const length = (field: DynamicField) => ['string', 'longString', 'array.string'].includes(field.type)
const isNumber = (field: DynamicField) => dynamicFieldTypes[field.type].storage === 'Number'
const toggles = ['required', 'indexed', 'unique', 'column', 'searchable', 'filterable', 'sortable', 'groupable'] as const
const defaultInputs = ref(new WeakMap<DynamicField, string>())
const keys = new WeakMap<DynamicField, number>()
let nextKey = 0

function fieldKey(field: DynamicField) {
  if (!keys.has(field)) keys.set(field, nextKey++)
  return keys.get(field)
}
function add() {
  fields.value.push({
    name: '', label: '', type: 'string', required: false, column: !props.underArray,
    searchable: false, filterable: false, sortable: false, groupable: false,
  })
}
function move(index: number, direction: number) {
  const [field] = fields.value.splice(index, 1)
  if (field) fields.value.splice(index + direction, 0, field)
}
function changeType(field: DynamicField, type: DynamicFieldType) {
  field.type = type
  if (!supportsDynamicUnique(type)) field.unique = false
  if (!supportsDynamicIndex(type)) field.indexed = false
  field.dateFormat = isDynamicDate(type) ? 'iso' : undefined
  field.default = undefined
  defaultInputs.value.delete(field)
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
  if (props.underArray && flag !== 'required') return false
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
  return defaultInputs.value.get(field) ?? (field.default === undefined ? '' : JSON.stringify(field.default))
}
function updateDefault(field: DynamicField, value: string | null) {
  defaultInputs.value.set(field, value ?? '')
  if (!value?.trim()) {
    field.default = undefined
    return
  }
  try {
    field.default = JSON.parse(value)
  } catch {
    // The Vuetify rule blocks submission until the input is valid JSON.
  }
}
function jsonRule(value: string) {
  if (!value?.trim()) return true
  try {
    JSON.parse(value)
    return true
  } catch {
    return t('dynamicentity.invalidJson')
  }
}
</script>

<template>
  <div>
    <div class="d-flex align-center justify-space-between mb-2">
      <span class="text-subtitle-1">{{ t('dynamicentity.field.fields') }}</span>
      <v-btn v-if="!readonly" prepend-icon="mdi-plus" variant="text" @click="add">
        {{ t('dynamicentity.addField') }}
      </v-btn>
    </div>
    <v-card v-for="(field, index) in fields" :key="fieldKey(field)" class="mb-3" variant="outlined">
      <v-card-text>
        <v-row dense>
          <v-col cols="12" md="4">
            <v-text-field v-model="field.name" :readonly="readonly" :label="t('dynamicentity.field.name')" />
          </v-col>
          <v-col cols="12" md="4">
            <v-text-field v-model="field.label" :readonly="readonly" :label="t('dynamicentity.field.label')" />
          </v-col>
          <v-col cols="12" md="4">
            <v-select :model-value="field.type" :items="types" :readonly="readonly"
                      :label="t('dynamicentity.field.type')" @update:model-value="changeType(field, $event as DynamicFieldType)" />
          </v-col>
          <v-col cols="12" md="6">
            <v-text-field :model-value="defaultText(field)" :readonly="readonly"
                          :label="t('dynamicentity.field.default')" :rules="[jsonRule]"
                          @update:model-value="updateDefault(field, $event)" />
          </v-col>
          <v-col v-if="isDynamicDate(field.type)" cols="12" md="6">
            <v-select :model-value="field.dateFormat"
                      :items="dynamicDateFormats.map(value => ({value, title: t('dynamicentity.dateFormats.' + value)}))"
                      :readonly="readonly" :label="t('dynamicentity.field.dateFormat')"
                      @update:model-value="field.dateFormat = $event" />
          </v-col>
          <v-col v-if="options(field)" cols="12" md="6">
            <v-combobox v-model="field.options" :readonly="readonly" :label="t('dynamicentity.field.options')" multiple chips />
          </v-col>
          <template v-if="length(field) || isNumber(field)">
            <v-col v-for="bound in (length(field) ? ['minLength', 'maxLength'] as const : ['min', 'max'] as const)"
                   :key="bound" cols="6" md="3">
              <v-text-field :model-value="field[bound]" :readonly="readonly" type="number"
                            :label="t('dynamicentity.field.' + bound)"
                            @update:model-value="field[bound] = $event === '' || $event == null ? undefined : Number($event)" />
            </v-col>
          </template>
          <v-col v-for="flag in toggles" :key="flag" cols="6" sm="4" lg="2">
            <v-checkbox v-model="field[flag]" hide-details density="compact" :disabled="!enabled(field, flag)"
                        :readonly="readonly" :label="t('dynamicentity.field.' + flag)" />
          </v-col>
        </v-row>
        <dynamic-field-editor v-if="nested(field) && field.fields" v-model="field.fields"
                              class="mt-3" :depth="depth + 1" :readonly="readonly" :unique-locked="uniqueLocked" :under-array="underArray || field.type === 'array.object'" />
      </v-card-text>
      <v-card-actions v-if="!readonly">
        <v-btn icon="mdi-arrow-up" :aria-label="t('dynamicentity.moveUp')" :disabled="index === 0" @click="move(index, -1)" />
        <v-btn icon="mdi-arrow-down" :aria-label="t('dynamicentity.moveDown')" :disabled="index === fields.length - 1" @click="move(index, 1)" />
        <v-spacer />
        <v-btn icon="mdi-delete-outline" :aria-label="t('action.delete')" @click="fields.splice(index, 1)" />
      </v-card-actions>
    </v-card>
  </div>
</template>
