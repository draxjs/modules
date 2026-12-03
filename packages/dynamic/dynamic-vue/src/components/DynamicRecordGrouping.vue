<script setup lang="ts">
import {isDynamicDate} from '@drax/dynamic-share'
import {computed, ref, watch} from 'vue'
import {useI18n} from 'vue-i18n'
import {useCrudButtonConfig, useCrudStore} from '@drax/crud-vue'
import type {IDraxGroupByDateFormat} from '@drax/crud-share'
import type {DynamicEntityRecordCrud} from '../cruds/DynamicEntityRecordCrud'

const props = defineProps<{entity: DynamicEntityRecordCrud}>()
const {t} = useI18n()
const buttonConfig = useCrudButtonConfig('groupBy')
const store = useCrudStore(props.entity.name)
const dialog = ref(false)
const selected = ref<string[]>([])
const applied = ref<string[]>([])
const dateFormat = ref<IDraxGroupByDateFormat>('day')
const rows = ref<Record<string, unknown>[]>([])
const pending = ref(false)
const error = ref(false)
const options = props.entity.groupingFields.map(([value, field]) => ({value, title: field.label}))
const dates = new Set(props.entity.groupingFields.filter(([, field]) => isDynamicDate(field.type)).map(([path]) => path))
const intervals = ['year', 'month', 'week', 'day', 'hour', 'minute', 'second']
const hasDate = computed(() => selected.value.some(path => dates.has(path)))
watch(dialog, value => {
  if (!value) {
    applied.value = []
    rows.value = []
    error.value = false
  }
})

async function group() {
  pending.value = true
  error.value = false
  const fields = [...selected.value]
  try {
    rows.value = await props.entity.provider.groupBy({fields, filters: store.filters, dateFormat: dateFormat.value})
    applied.value = fields
  } catch {
    error.value = true
  } finally {
    pending.value = false
  }
}
function label(path: string) {
  return options.find(option => option.value === path)?.title ?? path
}
</script>

<template>
  <v-tooltip location="top" :text="t('action.groupBy')">
    <template #activator="{props: tooltipProps}">
      <v-btn v-bind="tooltipProps" class="mr-1" :icon="buttonConfig.icon"
             :aria-label="t('action.groupBy')" :variant="buttonConfig.variant"
             :rounded="buttonConfig.rounded" :color="buttonConfig.color" @click="dialog = true" />
    </template>
  </v-tooltip>
  <v-dialog v-model="dialog" max-width="720" :persistent="pending">
    <v-card :title="t('action.groupBy')">
      <v-card-text>
        <v-select v-model="selected" :items="options" :label="t('dynamicentity.field.fields')" multiple chips />
        <v-select v-if="hasDate" v-model="dateFormat"
                  :items="intervals.map(value => ({value, title: t('crud.groupBy.dateFormat.' + value)}))"
                  :label="t('dynamicentity.dateInterval')" />
        <v-alert v-if="error" type="error">{{ t('dynamicentity.requestError') }}</v-alert>
        <v-table v-else-if="applied.length" density="compact">
          <thead><tr><th v-for="path in applied" :key="path">{{ label(path) }}</th><th>{{ t('dynamicentity.count') }}</th></tr></thead>
          <tbody><tr v-for="(row, index) in rows" :key="index">
            <td v-for="path in applied" :key="path">{{ row[path] ?? '–' }}</td><td>{{ row.count }}</td>
          </tr></tbody>
        </v-table>
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn :disabled="pending" @click="dialog = false">{{ t('action.close') }}</v-btn>
        <v-btn :disabled="!selected.length || selected.length > 10" :loading="pending" @click="group">{{ t('action.groupBy') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>
