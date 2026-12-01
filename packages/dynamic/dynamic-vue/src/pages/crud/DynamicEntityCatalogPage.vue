<script setup lang="ts">
import {computed, ref, watch} from 'vue'
import {useI18n} from 'vue-i18n'
import {DynamicEntityProvider} from '@drax/dynamic-front'
import type {DynamicEntityCatalogItem} from '@drax/dynamic-share'
import {useDynamicTenant} from '../../composables/useDynamicTenant'

const {t} = useI18n()
const active = useDynamicTenant()
const context = computed(() => active.value ? active.value.id + '/' + active.value.tenantId : '')
const items = ref<DynamicEntityCatalogItem[]>([])
const pending = ref(false)
const failed = ref(false)
const provider = new DynamicEntityProvider()

watch(context, async (scope, _, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  items.value = []
  failed.value = false
  pending.value = !!scope
  if (!scope) return
  try {
    const catalog = await provider.catalog()
    if (current) items.value = catalog
  } catch {
    if (current) failed.value = true
  } finally {
    if (current) pending.value = false
  }
}, {immediate: true})
</script>

<template>
  <v-container>
    <h1 class="text-h5 mb-4">{{ t('dynamicentity.catalog') }}</h1>
    <v-alert v-if="!context" type="info">{{ t('dynamicentity.requestError') }}</v-alert>
    <v-progress-linear v-else-if="pending" indeterminate />
    <v-alert v-else-if="failed" type="error">{{ t('dynamicentity.requestError') }}</v-alert>
    <v-alert v-else-if="!items.length" type="info">{{ t('dynamicentity.emptyCatalog') }}</v-alert>
    <v-list v-else>
      <v-list-item v-for="item in items" :key="item.tenantSlug + '/' + item.identifier" :title="item.label" :subtitle="item.tenantSlug + '/' + item.identifier" append-icon="mdi-chevron-right"
                   :to="{name: 'DynamicEntityRecordCrudPage', params: {tenantSlug: item.tenantSlug, identifier: item.identifier}}" />
    </v-list>
  </v-container>
</template>
