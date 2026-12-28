<script setup lang="ts">
import {computed, mergeProps, ref, watch, type ComponentPublicInstance} from 'vue'
import {useI18n} from 'vue-i18n'
import type {IEntityCrud} from '@drax/crud-share'
import {useCrud, type FormJsonError} from '../composables/UseCrud'
import {getCrudButtonConfig} from '../config/CrudButtonConfig'

const {entity, operation} = defineProps<{
  entity: IEntityCrud
  operation: 'create' | 'view'
}>()

const {t: translateAction} = useI18n({useScope: 'global'})
const {t} = useI18n({
  useScope: 'local',
  messages: {
    en: {
      create: 'Create from JSON',
      view: 'View JSON',
      includeId: 'Include _id',
      instructions: 'Enter one record as a JSON object in braces {braces}. Use the entity’s field names as keys.',
      syntax: 'Check the JSON syntax, including quotes, commas and brackets.',
      arrayRoot: 'The JSON is valid, but [] represents a list. To create one record, paste only one object without the outer brackets.',
      objectRequired: 'A single JSON object is required to create a record.',
      insertTemplate: 'Insert template',
      replace: 'Replace the current JSON with the empty template?',
      copy: 'Copy JSON',
      copied: 'JSON copied',
      copyFailed: 'Could not copy automatically. Copy the selected text manually.',
    },
    es: {
      create: 'Crear desde JSON',
      view: 'Ver JSON',
      includeId: 'Incluir _id',
      instructions: 'Ingresá un solo registro como objeto JSON entre llaves {braces}. Usá los nombres de los campos de la entidad como claves.',
      syntax: 'Revisá la sintaxis del JSON, incluidas las comillas, las comas y las llaves.',
      arrayRoot: 'El JSON es válido, pero los corchetes [] indican una lista. Para crear un registro, pegá un solo objeto sin los corchetes exteriores.',
      objectRequired: 'Para crear un registro se necesita un único objeto JSON.',
      insertTemplate: 'Insertar plantilla',
      replace: '¿Reemplazar el JSON actual por la plantilla vacía?',
      copy: 'Copiar JSON',
      copied: 'JSON copiado',
      copyFailed: 'No se pudo copiar automáticamente. Copiá el texto seleccionado manualmente.',
    },
  },
})

const {getFormJson, getFormJsonTemplate, applyFormJson} = useCrud(entity)
const dialog = ref(false)
const includeId = ref(false)
const inputJson = ref('')
const jsonError = ref<FormJsonError>()
const copyStatus = ref<'copied' | 'copyFailed'>()
const jsonField = ref<ComponentPublicInstance | null>(null)

const isCreate = computed(() => operation === 'create')
const buttonConfig = computed(() => getCrudButtonConfig(isCreate.value ? 'createFromJson' : 'viewJson'))
const outputJson = computed(() => !isCreate.value && dialog.value ? getFormJson(includeId.value) : '')
const title = computed(() => t(operation))

watch(dialog, (open) => {
  if (open) {
    includeId.value = false
    inputJson.value = ''
    jsonError.value = undefined
    copyStatus.value = undefined
  }
})

watch(outputJson, () => {
  copyStatus.value = undefined
})

function insertTemplate() {
  if (inputJson.value.trim() && !window.confirm(t('replace'))) return
  inputJson.value = getFormJsonTemplate()
  jsonError.value = undefined
  jsonField.value?.$el.querySelector('textarea')?.focus()
}

function applyJson() {
  if (applyFormJson(inputJson.value, reason => { jsonError.value = reason })) {
    dialog.value = false
  }
}

async function copyJson() {
  const json = outputJson.value
  let copied = false
  if (navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(json)
      copied = true
    } catch {
      // The selected textarea can also be copied on origins without clipboard access.
    }
  }

  if (!dialog.value || json !== outputJson.value) {
    return
  }
  if (!copied) {
    const textarea = jsonField.value?.$el.querySelector('textarea')
    textarea?.select()
    try {
      copied = !!textarea && !!document.execCommand?.('copy')
    } catch {
      copied = false
    }
  }
  copyStatus.value = copied ? 'copied' : 'copyFailed'
}
</script>

<template>
  <v-dialog v-model="dialog" :aria-label="title" max-width="800" scrollable>
    <template #activator="{props: dialogProps}">
      <v-tooltip :text="title" location="top">
        <template #activator="{props: tooltipProps}">
          <v-btn
              v-bind="mergeProps(dialogProps, tooltipProps)"
              :id="isCreate ? 'crud-create-from-json-button' : 'crud-view-json-button'"
              :aria-label="title"
              :icon="buttonConfig.icon"
              :variant="buttonConfig.variant"
              :rounded="buttonConfig.rounded"
              :color="buttonConfig.color"
          />
        </template>
      </v-tooltip>
    </template>

    <v-card>
      <v-card-title>{{ title }}</v-card-title>
      <v-card-text>
        <p v-if="isCreate" class="mb-4">{{ t('instructions', {braces: '{}'}) }}</p>
        <v-checkbox v-else v-model="includeId" :label="t('includeId')" density="compact" hide-details />
        <v-textarea
            ref="jsonField"
            class="crud-record-json__textarea"
            :model-value="isCreate ? inputJson : outputJson"
            label="JSON"
            :readonly="!isCreate"
            :spellcheck="false"
            :error-messages="jsonError ? t(jsonError) : undefined"
            rows="16"
            variant="outlined"
            @update:model-value="inputJson = $event; jsonError = undefined"
        />
        <p v-if="!isCreate" role="status">{{ copyStatus ? t(copyStatus) : '' }}</p>
      </v-card-text>
      <v-card-actions class="flex-wrap">
        <v-btn v-if="isCreate" prepend-icon="mdi-code-json" @click="insertTemplate">
          {{ t('insertTemplate') }}
        </v-btn>
        <v-spacer />
        <v-btn @click="dialog = false">{{ translateAction(isCreate ? 'action.cancel' : 'action.close') }}</v-btn>
        <v-btn v-if="isCreate" color="primary" :disabled="!inputJson.trim()" @click="applyJson">
          {{ translateAction('action.apply') }}
        </v-btn>
        <v-btn v-else color="primary" prepend-icon="mdi-content-copy" @click="copyJson">{{ t('copy') }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.crud-record-json__textarea :deep(textarea) {
  font-family: monospace;
}
</style>
