<script setup lang="ts">
import {ref} from 'vue'
import {useI18n} from 'vue-i18n'
import {Crud, useCrud} from '@drax/crud-vue'
import type {DynamicEntity} from '@drax/dynamic-share'
import {DynamicEntityCrud} from '../../cruds/DynamicEntityCrud'
import DynamicFieldEditor from '../../components/DynamicFieldEditor.vue'
import DynamicEntityActions from '../../components/DynamicEntityActions.vue'

const entity = new DynamicEntityCrud()
const {operation, dialog, doPaginate, onDelete} = useCrud(entity)
const pending = ref(false)
const error = ref('')
const {t} = useI18n()

async function transition(item: DynamicEntity, action: 'publish' | 'archive') {
  pending.value = true
  error.value = ''
  try {
    await entity.provider.transition(item._id, action)
    dialog.value = false
    await doPaginate()
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : t('dynamicentity.requestError')
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <v-alert v-if="error && !dialog" class="ma-3" type="error" closable @click:close="error = ''">{{ error }}</v-alert>
  <crud :entity="entity">
    <template #item.status="{item}">
      <v-chip size="small">{{ t('dynamicentity.status.' + (item as DynamicEntity).status) }}</v-chip>
    </template>
    <template #item.actions="{item}">
      <dynamic-entity-actions :item="item as DynamicEntity" :disabled="pending" @transition="transition" />
      <v-btn v-if="(item as DynamicEntity).status === 'draft'" icon="mdi-delete-outline"
             size="small" variant="text" :aria-label="t('action.delete')" @click="onDelete(item as DynamicEntity)" />
    </template>
    <template #dialog-toolbar-actions="{form, operation: currentOperation}">
      <dynamic-entity-actions v-if="currentOperation === 'view'" :item="form" :disabled="pending" @transition="transition" />
    </template>
    <template #tools>
      <v-alert v-if="error && operation === 'view'" class="ma-3" type="error" closable @click:close="error = ''">{{ error }}</v-alert>
    </template>
    <template #field.status="{modelValue}">
      <v-text-field :model-value="t('dynamicentity.status.' + modelValue)" :label="t('dynamicentity.field.status')" readonly />
    </template>
    <template #field.identifier="{form, modelValue, setValue}">
      <v-text-field :model-value="modelValue" :readonly="operation === 'view' || operation === 'delete' || (operation === 'edit' && form.status !== 'draft')"
                    :label="t('dynamicentity.field.identifier')" @update:model-value="setValue" />
    </template>
    <template #field.collection="{form, modelValue, setValue}">
      <v-text-field :model-value="modelValue" :readonly="operation === 'view' || operation === 'delete' || (operation === 'edit' && form.status !== 'draft')"
                    :label="t('dynamicentity.field.collection')" placeholder="dynamic_…" @update:model-value="setValue" />
    </template>
    <template #field.fields="{modelValue, setValue}">
      <dynamic-field-editor :model-value="modelValue ?? []" :readonly="operation === 'view' || operation === 'delete'" @update:model-value="setValue" />
    </template>
  </crud>
</template>
