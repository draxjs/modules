<script setup lang="ts">
import {computed, ref, shallowRef, watch} from 'vue'
import {useRoute} from 'vue-router'
import {useI18n} from 'vue-i18n'
import {DynamicEntityRecordProvider} from '@drax/dynamic-front'
import {useDynamicTenant} from '../../composables/useDynamicTenant'
import {DynamicEntityRecordCrud} from '../../cruds/DynamicEntityRecordCrud'
import DynamicRecordCrudView from '../../components/DynamicRecordCrudView.vue'

const route = useRoute()
const {t} = useI18n()
const active = useDynamicTenant()
const context = computed(() => active.value ? active.value.id + '/' + active.value.tenantId : '')
const tenantSlug = computed(() => String(route.params.tenantSlug ?? ''))
const identifier = computed(() => String(route.params.identifier ?? ''))
const entity = shallowRef<DynamicEntityRecordCrud>()
const pending = ref(false)
const failed = ref(false)

watch([tenantSlug, identifier, context], async ([owner, name, scope], _, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  entity.value = undefined
  failed.value = false
  pending.value = !!scope
  if (!scope) return
  try {
    const metadata = await new DynamicEntityRecordProvider(owner, name).metadata()
    if (current) entity.value = new DynamicEntityRecordCrud(metadata, scope, t('dynamicentity.invalidValue'))
  } catch {
    if (current) failed.value = true
  } finally {
    if (current) pending.value = false
  }
}, {immediate: true})
</script>

<template>
  <v-alert v-if="!context" class="ma-3" type="info">{{ t('dynamicentity.requestError') }}</v-alert>
  <v-progress-linear v-else-if="pending" indeterminate />
  <v-alert v-else-if="failed" class="ma-3" type="error">{{ t('dynamicentity.requestError') }}</v-alert>
  <dynamic-record-crud-view v-else-if="entity" :key="entity.name" :entity="entity" />
</template>
