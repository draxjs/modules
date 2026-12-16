<script setup lang="ts">
import {computed, ref, shallowRef, watch} from 'vue'
import {useRoute} from 'vue-router'
import {useI18n} from 'vue-i18n'
import {ClientError} from '@drax/common-front'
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
const failure = ref<'unavailable' | 'error'>()

watch([tenantSlug, identifier, context], async ([owner, name, scope], _, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  entity.value = undefined
  failure.value = undefined
  pending.value = !!scope
  if (!scope) return
  try {
    const metadata = await new DynamicEntityRecordProvider(owner, name).metadata()
    if (current) entity.value = new DynamicEntityRecordCrud(metadata, scope, t('dynamicentity.invalidValue'))
  } catch (cause) {
    if (!current) return
    const notFound = cause instanceof ClientError && 'statusCode' in cause.error && cause.error.statusCode === 404
    failure.value = notFound ? 'unavailable' : 'error'
  } finally {
    if (current) pending.value = false
  }
}, {immediate: true})
</script>

<template>
  <v-alert v-if="!context || failure === 'unavailable'" class="ma-3" type="info" color="blue">
    {{ t('dynamicentity.resourceUnavailable') }}
  </v-alert>
  <v-progress-linear v-else-if="pending" indeterminate />
  <v-alert v-else-if="failure === 'error'" class="ma-3" type="error">{{ t('dynamicentity.requestError') }}</v-alert>
  <dynamic-record-crud-view v-else-if="entity" :key="entity.name" :entity="entity" />
</template>
