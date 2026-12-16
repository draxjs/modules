<script setup lang="ts">
import {computed, onBeforeUnmount, ref} from 'vue'
import {useI18n} from 'vue-i18n'
import type {DynamicEntityRecordProvider} from '@drax/dynamic-front'

interface Item {
  url: string;
  fileName: string;
  rowCount: number;
  successCount?: number;
  errorCount?: number;
  time: number;
  separator?: string | null;
  totalHeaders?: number;
  identifiedHeaders?: number;
  headers?: string[];
  unknownHeaders?: string[];
}

const props = defineProps<{files: Item[]; provider: DynamicEntityRecordProvider; report?: boolean}>()
const {t} = useI18n()
const showCsv = computed(() => props.report && props.files.some(item => item.totalHeaders != null))

function separatorLabel(separator?: string | null) {
  if (separator === ',') return t('dynamicentity.csv.comma')
  if (separator === ';') return t('dynamicentity.csv.semicolon')
  return separator ?? '—'
}

const pending = ref('')
const error = ref('')
let mounted = true
onBeforeUnmount(() => { mounted = false })

async function download(item: Item) {
  pending.value = item.url
  error.value = ''
  try {
    const content = await props.provider.fileContent(item.url)
    if (!mounted) return
    const type = item.fileName.endsWith('.csv') ? 'text/csv;charset=utf-8' : 'application/json'
    const url = URL.createObjectURL(new Blob([content], {type}))
    const link = document.createElement('a')
    link.href = url
    link.download = item.fileName
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch {
    if (mounted) error.value = t('dynamicentity.downloadError')
  } finally {
    pending.value = ''
  }
}
</script>

<template>
  <v-alert v-if="error" type="error" density="compact">{{ error }}</v-alert>
  <v-table v-if="files.length" density="compact">
    <thead>
      <tr>
        <th>{{ t('crud.import.link') }}</th>
        <template v-if="showCsv">
          <th>{{ t('dynamicentity.csv.separator') }}</th>
          <th>{{ t('dynamicentity.csv.totalHeaders') }}</th>
          <th>{{ t('dynamicentity.csv.identifiedHeaders') }}</th>
        </template>
        <th>{{ t('crud.import.rows') }}</th>
        <th v-if="report">{{ t('crud.import.success') }}</th>
        <th v-if="report">{{ t('crud.import.error') }}</th>
        <th>{{ t('crud.import.time') }}</th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="item in files" :key="item.url">
        <td>
          <v-btn variant="text" :disabled="!!pending" :loading="pending === item.url" @click="download(item)">
            {{ report ? t('dynamicentity.importReport', {format: item.fileName.split('.').pop()?.toUpperCase()}) : item.fileName }}
          </v-btn>
        </td>
        <template v-if="showCsv">
          <td>{{ separatorLabel(item.separator) }}</td>
          <td :title="item.headers?.join(', ')">{{ item.totalHeaders ?? '—' }}</td>
          <td>
            <v-tooltip v-if="item.unknownHeaders?.length" location="top" max-width="420"
                       :text="t('dynamicentity.csv.unknownHeaders', {headers: item.unknownHeaders.join(', ')})">
              <template #activator="{ props: tooltipProps }">
                <span v-bind="tooltipProps" tabindex="0" class="text-error cursor-help">
                  {{ item.identifiedHeaders }}
                </span>
              </template>
            </v-tooltip>
            <template v-else>{{ item.identifiedHeaders ?? '—' }}</template>
          </td>
        </template>
        <td>{{ item.rowCount }}</td>
        <td v-if="report">{{ item.successCount }}</td>
        <td v-if="report">{{ item.errorCount }}</td>
        <td>{{ item.time }} ms</td>
      </tr>
    </tbody>
  </v-table>
</template>
