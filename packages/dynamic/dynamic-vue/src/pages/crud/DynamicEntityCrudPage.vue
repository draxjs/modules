<script setup lang="ts">
import {computed, ref} from 'vue'
import {useI18n} from 'vue-i18n'
import {Crud, useCrud, useCrudStore, useInputErrorI18n} from '@drax/crud-vue'
import {dynamicCollectionPrefix} from '@drax/dynamic-share'
import type {DynamicEntity} from '@drax/dynamic-share'
import {DynamicEntityCrud} from '../../cruds/DynamicEntityCrud'
import DynamicFieldEditor from '../../components/DynamicFieldEditor.vue'
import DynamicEntityActions from '../../components/DynamicEntityActions.vue'

const entity = new DynamicEntityCrud()
const {operation, dialog, doPaginate, onDelete} = useCrud(entity)
const pending = ref(false)
const error = ref('')
const {t, te} = useI18n()
const store = useCrudStore(entity.name)
const {inputErrorsI18n} = useInputErrorI18n(entity)
const invalidFields = computed(() => Object.keys(store.inputErrors ?? {}))

function fieldLabel(path: string) {
  return path.split('.').filter(Boolean).map(segment => {
    if (/^\d+$/.test(segment)) return String(Number(segment) + 1)
    const key = 'dynamicentity.field.' + segment
    return te(key) ? t(key) : segment
  }).join(' › ') || t('dynamicentity.entity')
}

function collectionSuffix(value: string | null | undefined) {
  return value?.startsWith(dynamicCollectionPrefix) ? value.slice(dynamicCollectionPrefix.length) : value
}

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
      <v-alert v-if="invalidFields.length" type="error" class="ma-3" :title="t('dynamicentity.validationTitle')">
        <ul class="ps-5">
          <li v-for="path in invalidFields" :key="path">
            <strong>{{ fieldLabel(path) }}</strong> · {{ inputErrorsI18n(path).join(' · ') }}
          </li>
        </ul>
      </v-alert>
      <v-alert v-if="error && operation === 'view'" class="ma-3" type="error" closable @click:close="error = ''">{{ error }}</v-alert>
    </template>
    <template #field.status="{modelValue}">
      <v-text-field :model-value="t('dynamicentity.status.' + modelValue)" :label="t('dynamicentity.field.status')" readonly />
    </template>
    <template #field.identifier="{form, modelValue, setValue}">
      <v-text-field :model-value="modelValue" :readonly="operation === 'view' || operation === 'delete' || (operation === 'edit' && form.status !== 'draft')"
                    :label="t('dynamicentity.field.identifier')" :error-messages="inputErrorsI18n('identifier')" @update:model-value="setValue" />
    </template>
    <template #field.collection="{form, modelValue, setValue}">
      <v-text-field :model-value="collectionSuffix(modelValue)" :prefix="dynamicCollectionPrefix" persistent-placeholder
                    :readonly="operation === 'view' || operation === 'delete' || (operation === 'edit' && form.status !== 'draft')"
                    :label="t('dynamicentity.field.collection')" :error-messages="inputErrorsI18n('collection')"
                    @update:model-value="setValue" />
    </template>
    <template #field.fields="{modelValue, setValue}">
      <dynamic-field-editor :model-value="modelValue ?? []" :readonly="operation === 'view' || operation === 'delete'" @update:model-value="setValue" />
    </template>
  </crud>
</template>
