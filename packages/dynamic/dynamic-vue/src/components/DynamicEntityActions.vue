<script setup lang="ts">
import {computed} from 'vue'
import {useCrudButtonConfig} from '@drax/crud-vue'
import {useI18n} from 'vue-i18n'
import {useAuth} from '@drax/identity-vue'
import {dynamicRecordPermissions} from '@drax/dynamic-share'
import type {DynamicEntity} from '@drax/dynamic-share'

const props = defineProps<{item: DynamicEntity; disabled?: boolean}>()
defineEmits<{transition: [item: DynamicEntity, action: 'publish' | 'archive']}>()
const {hasPermission} = useAuth()
const {t} = useI18n()
const recordsConfig = useCrudButtonConfig('openRouteForm')
const transitionConfig = useCrudButtonConfig('update')
const transition = computed(() => {
  if (props.item.status === 'published') return {action: 'archive', icon: 'mdi-archive-outline'} as const
  if (props.item.status === 'archived') return {action: 'publish', icon: 'mdi-archive-arrow-up-outline'} as const
  return {action: 'publish', icon: 'mdi-upload-outline'} as const
})
const transitionLabel = computed(() =>
  t('dynamicentity.' + (props.item.status === 'archived' ? 'reactivate' : transition.value.action)))
</script>

<template>
  <v-tooltip v-if="item.status === 'published' && hasPermission(dynamicRecordPermissions.View)"
             location="top" :text="t('dynamicentity.openRecords')">
    <template #activator="{props: tooltipProps}">
      <v-btn v-bind="tooltipProps" class="mr-1" icon="mdi-table"
             :aria-label="t('dynamicentity.openRecords')" :variant="recordsConfig.variant"
             :rounded="recordsConfig.rounded" :color="recordsConfig.color"
             :to="{name: 'DynamicEntityRecordCrudPage', params: {tenantSlug: item.tenantSlug, identifier: item.identifier}}" />
    </template>
  </v-tooltip>
  <v-tooltip v-if="item.status" location="top" :text="transitionLabel">
    <template #activator="{props: tooltipProps}">
      <v-btn v-bind="tooltipProps" class="mr-1" :icon="transition.icon" :aria-label="transitionLabel"
             :variant="transitionConfig.variant" :rounded="transitionConfig.rounded" :color="transitionConfig.color"
             :disabled="disabled" @click="$emit('transition', item, transition.action)" />
    </template>
  </v-tooltip>
</template>
