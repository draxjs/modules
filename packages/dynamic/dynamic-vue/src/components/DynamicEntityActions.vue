<script setup lang="ts">
import {useI18n} from 'vue-i18n'
import {useAuth} from '@drax/identity-vue'
import {dynamicRecordPermissions} from '@drax/dynamic-share'
import type {DynamicEntity} from '@drax/dynamic-share'

defineProps<{item: DynamicEntity; disabled?: boolean}>()
defineEmits<{transition: [item: DynamicEntity, action: 'publish' | 'archive']}>()
const {hasPermission} = useAuth()
const {t} = useI18n()
</script>

<template>
  <v-btn v-if="item.status === 'published' && hasPermission(dynamicRecordPermissions.View)"
         size="small" variant="text" :to="{name: 'DynamicEntityRecordCrudPage', params: {identifier: item.identifier}}">
    {{ t('dynamicentity.openRecords') }}
  </v-btn>
  <v-btn v-if="item.status" size="small" variant="text" :disabled="disabled"
         @click="$emit('transition', item, item.status === 'published' ? 'archive' : 'publish')">
    {{ t('dynamicentity.' + (item.status === 'published' ? 'archive' : item.status === 'archived' ? 'reactivate' : 'publish')) }}
  </v-btn>
</template>
