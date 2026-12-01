<script setup lang="ts">
import {onBeforeUnmount, ref} from 'vue'
import {useI18n} from 'vue-i18n'
import type {DynamicEntityRecordProvider} from '@drax/dynamic-front'

interface Item {
  url: string;
  fileName: string;
  rowCount: number;
  successCount?: number;
  errorCount?: number;
  time: number;
}

const props = defineProps<{files: Item[]; provider: DynamicEntityRecordProvider; report?: boolean}>()
const {t} = useI18n()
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
            {{ item.fileName }}
          </v-btn>
        </td>
        <td>{{ item.rowCount }}</td>
        <td v-if="report">{{ item.successCount }}</td>
        <td v-if="report">{{ item.errorCount }}</td>
        <td>{{ item.time }} ms</td>
      </tr>
    </tbody>
  </v-table>
</template>
