<script setup lang="ts">
import {computed, ref, watch} from 'vue'
import {useI18n} from 'vue-i18n'
import {formatDateTime} from '@drax/common-front'
import {Crud, useCrud, useCrudStore, useInputErrorI18n} from '@drax/crud-vue'
import {TenantCrud, useAuth, useAuthStore} from '@drax/identity-vue'
import {
  dynamicGlobalScope, dynamicScopedCollectionPrefix, multipleOptionsRequired, normalizeDynamicTenantName,
} from '@drax/dynamic-share'
import type {DynamicEntity, DynamicEntityTenantOption} from '@drax/dynamic-share'
import {DynamicEntityCrud} from '../../cruds/DynamicEntityCrud'
import DynamicFieldEditor from '../../components/DynamicFieldEditor.vue'
import DynamicEntityApiDialog from '../../components/DynamicEntityApiDialog.vue'
import DynamicEntityActions from '../../components/DynamicEntityActions.vue'
import {useDynamicTenant} from '../../composables/useDynamicTenant'

const entity = new DynamicEntityCrud(() => canChooseTenant.value)
// Add new default columns to existing preferences once.
try {
  const columnsKey = 'crud_visible_columns_' + entity.name.toLowerCase()
  const stored = localStorage.getItem(columnsKey)
  const columns = stored ? JSON.parse(stored) : null
  for (const [column, suffix] of [['tenant', 'tenant_added'], ['createdAt', 'created_at_added']]) {
    const migrationKey = `${columnsKey}_${suffix}`
    if (localStorage.getItem(migrationKey)) continue
    if (Array.isArray(columns) && columns.length > 0 && !columns.includes(column)) {
      columns.push(column)
      localStorage.setItem(columnsKey, JSON.stringify(columns))
    }
    localStorage.setItem(migrationKey, 'true')
  }
} catch {
  // Crud can use its default columns when browser storage is unavailable.
}

const {operation, dialog, doPaginate, onDelete} = useCrud(entity)
const pending = ref(false)
const error = ref('')
const {t, te, locale} = useI18n()
const store = useCrudStore(entity.name)
const {inputErrorsI18n} = useInputErrorI18n(entity)
const authStore = useAuthStore()
const {hasPermission} = useAuth()
const activeTenant = useDynamicTenant()
const canCreateGlobal = computed(() => hasPermission(entity.permissions.createGlobal))
const canChooseTenant = computed(() => dialog.value && ['create', 'edit'].includes(operation.value) && !activeTenant.value?.tenantId &&
  hasPermission(TenantCrud.instance.permissions.manage))
const tenantOptions = ref<DynamicEntityTenantOption[]>([])
const tenantLoading = ref(false)
const tenantLoadError = ref(false)

watch(canChooseTenant, async (choose, _, onCleanup) => {
  tenantOptions.value = []
  tenantLoadError.value = false
  tenantLoading.value = choose
  if (!choose) return
  let current = true
  onCleanup(() => { current = false })
  try {
    const options = await entity.provider.tenantOptions()
    if (current) tenantOptions.value = options
  } catch {
    if (current) tenantLoadError.value = true
  } finally {
    if (current) tenantLoading.value = false
  }
})

const invalidFields = computed(() => Object.keys(store.inputErrors ?? {}).map(path => {
  const reasons: string[] = store.getFieldInputErrors(path)
  if (!reasons.includes(multipleOptionsRequired)) return {path}
  const field = path.split('.').slice(0, -1).reduce((item, key) => item?.[key], store.form)
  const name = field?.name || fieldLabel(path)
  return {path, message: reasons.map(reason => te(reason) ? t(reason, {name}) : reason).join(' · ')}
}))

function fieldLabel(path: string) {
  return path.split('.').filter(Boolean).map(segment => {
    if (/^\d+$/.test(segment)) return String(Number(segment) + 1)
    const key = 'dynamicentity.field.' + segment
    return te(key) ? t(key) : segment
  }).join(' › ') || t('dynamicentity.entity')
}

function collectionPrefix(form: Partial<DynamicEntity>) {
  const id = activeTenant.value?.tenantId ?? form.tenant
  if (!id) return dynamicScopedCollectionPrefix(dynamicGlobalScope)
  if (form.tenantSlug && (!canChooseTenant.value || !tenantOptions.value.some(option => option._id === id))) {
    return dynamicScopedCollectionPrefix(form.tenantSlug)
  }
  const name = tenantOptions.value.find(option => option._id === id)?.name
    ?? authStore.authUser?.tenant?.name
    ?? form.tenantDetails?.name
    ?? ''
  return dynamicScopedCollectionPrefix(normalizeDynamicTenantName(name))
}

function collectionSuffix(value: string | null | undefined, scope?: string) {
  if (!scope || !value) return value
  const prefix = dynamicScopedCollectionPrefix(scope)
  return value.startsWith(prefix) ? value.slice(prefix.length) : value
}

const publishedId = computed(() => dialog.value && operation.value === 'edit' && store.form.status === 'published'
  ? store.form._id : undefined)
const hasRecords = ref(true)
const recordCheckFailed = ref(false)

watch(publishedId, async (id, _, onCleanup) => {
  hasRecords.value = true
  recordCheckFailed.value = false
  if (!id) return
  let current = true
  onCleanup(() => { current = false })
  try {
    const result = await entity.provider.hasRecords(id)
    if (current) hasRecords.value = result
  } catch {
    if (current) recordCheckFailed.value = true
  }
})

const collectionEdited = ref(false)
watch(dialog, open => {
  if (!open) collectionEdited.value = false
})

watch([() => store.form.identifier, () => collectionPrefix(store.form)], ([identifier, prefix]) => {
  if (operation.value !== 'create' || !dialog.value || collectionEdited.value) return
  const suffix = String(identifier ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
  const name = /^\d/.test(suffix) ? 'entity_' + suffix : suffix
  store.form.collection = name.slice(0, 100 - prefix.length).replace(/_+$/, '')
})

function requiredCollection(value: string | null | undefined) {
  return Boolean(value?.trim()) || t('validation.required')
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
    <template #item.tenant="{item}">
      {{ (item as DynamicEntity).tenantDetails?.name ?? (item as DynamicEntity).tenant ?? dynamicGlobalScope }}
    </template>
    <template #item.status="{item}">
      <v-chip size="small">{{ t('dynamicentity.status.' + (item as DynamicEntity).status) }}</v-chip>
    </template>
    <template #item.createdAt="{value}">
      {{ formatDateTime(value, locale) }}
    </template>
    <template #item.updatedAt="{value}">
      {{ formatDateTime(value, locale) }}
    </template>
    <template #item.tags="{value}">
      <div v-if="Array.isArray(value) && value.length" class="d-flex flex-wrap ga-1 py-1">
        <v-chip v-for="(tag, index) in value" :key="index" size="small" :text="tag" />
      </div>
    </template>
    <template #item.description="{value}">
      <v-tooltip v-if="value" :text="value" location="top" max-width="420"
                 content-class="dynamic-entity-description-tooltip">
        <template #activator="{props}">
          <span v-bind="props" class="dynamic-entity-description d-inline-block text-truncate" tabindex="0">
            {{ value }}
          </span>
        </template>
      </v-tooltip>
    </template>
    <template #item.actions="{item}">
      <dynamic-entity-api-dialog :tenant-slug="(item as DynamicEntity).tenantSlug" :identifier="(item as DynamicEntity).identifier" :label="(item as DynamicEntity).label"
                                 :fields="(item as DynamicEntity).fields" :status="(item as DynamicEntity).status" />
      <dynamic-entity-actions :item="item as DynamicEntity" :disabled="pending" @transition="transition" />
      <v-btn v-if="(item as DynamicEntity).status === 'draft' && hasPermission(entity.permissions.delete)" icon="mdi-delete-outline"
             size="small" variant="text" :aria-label="t('action.delete')" @click="onDelete(item as DynamicEntity)" />
    </template>
    <template #dialog-toolbar-actions="{form, operation: currentOperation}">
      <dynamic-entity-actions v-if="currentOperation === 'view'" :item="form" :disabled="pending" @transition="transition" />
    </template>
    <template #tools>
      <v-alert v-if="invalidFields.length" type="error" class="ma-3 flex-0-0" :title="t('dynamicentity.validationTitle')">
        <ul class="ps-5 validation-errors">
          <li v-for="{path, message} in invalidFields" :key="path">
            <template v-if="message">{{ message }}</template>
            <template v-else><strong>{{ fieldLabel(path) }}</strong> · {{ inputErrorsI18n(path).join(' · ') }}</template>
          </li>
        </ul>
      </v-alert>
      <v-alert v-if="error && operation === 'view'" class="ma-3 flex-0-0" type="error" closable @click:close="error = ''">{{ error }}</v-alert>
    </template>
    <template #field.status="{modelValue}">
      <v-text-field :model-value="t('dynamicentity.status.' + modelValue)" :label="t('dynamicentity.field.status')" readonly />
    </template>
    <template #field.identifier="{form, modelValue, setValue}">
      <v-text-field :model-value="modelValue" :readonly="operation === 'view' || operation === 'delete' || (operation === 'edit' && form.status !== 'draft')"
                    :label="t('dynamicentity.field.identifier')" :error-messages="inputErrorsI18n('identifier')" @update:model-value="setValue" />
    </template>
    <template #field.collection="{form, modelValue, setValue}">
      <v-text-field :model-value="form.status && form.status !== 'draft' ? modelValue : collectionSuffix(modelValue, form.tenantSlug)"
                    :prefix="form.status && form.status !== 'draft' ? undefined : collectionPrefix(form)" persistent-placeholder
                    :readonly="operation === 'view' || operation === 'delete' || (operation === 'edit' && form.status !== 'draft')"
                    :label="t('dynamicentity.field.collection')" :rules="[requiredCollection]"
                    :error-messages="inputErrorsI18n('collection')"
                    @update:model-value="value => { collectionEdited = true; setValue(value) }" />
    </template>
    <template #field.tenant="{modelValue, setValue}">
      <v-autocomplete v-if="canChooseTenant"
                      :model-value="modelValue" :items="tenantOptions" item-title="name" item-value="_id"
                      :label="t('dynamicentity.field.tenant')" :hint="canCreateGlobal ? t('dynamicentity.tenantHint') : undefined"
                      persistent-hint :clearable="canCreateGlobal"
                      :loading="tenantLoading" :error-messages="tenantLoadError ? [t('dynamicentity.tenantLoadError')] : inputErrorsI18n('tenant')"
                      @update:model-value="setValue($event ?? null)" />
      <v-text-field v-else persistent-placeholder
                    :model-value="operation === 'create' && activeTenant?.tenantId ? (authStore.authUser?.tenant?.name ?? activeTenant.tenantId) : modelValue"
                    :placeholder="operation !== 'create' || canCreateGlobal ? t('dynamicentity.sharedTenant') : undefined"
                    :label="t('dynamicentity.field.tenant')" :error-messages="inputErrorsI18n('tenant')" readonly />
    </template>
    <template #field.strictImportHeaders="{modelValue, setValue}">
      <div class="d-inline-flex align-center">
        <v-switch :model-value="modelValue ?? true" :label="t('dynamicentity.field.strictImportHeaders')"
                  inset color="primary" density="compact" hide-details="auto"
                  :readonly="operation === 'view' || operation === 'delete'"
                  :error-messages="inputErrorsI18n('strictImportHeaders')" @update:model-value="setValue" />
        <v-tooltip location="top" max-width="360" :text="t('dynamicentity.strictImportHeadersHint')">
          <template #activator="{props: tooltipProps}">
            <span v-bind="tooltipProps" tabindex="0" class="d-inline-flex ms-2 text-medium-emphasis">
              <v-icon icon="mdi-information-outline" size="small" />
            </span>
          </template>
        </v-tooltip>
      </div>
    </template>
    <template #field.fields="{form, modelValue, setValue}">
      <v-alert v-if="recordCheckFailed" type="warning" class="mb-3">{{ t('dynamicentity.recordCheckFailed') }}</v-alert>
      <dynamic-field-editor :entity-name="entity.name" :model-value="modelValue ?? []"
                            :published="operation === 'edit' && form.status !== 'draft'" :archived="form.status === 'archived'"
                            :has-records="form.status === 'published' && hasRecords"
                            :unique-locked="operation === 'edit' && form.status !== 'draft'"
                            :readonly="operation === 'view' || operation === 'delete'" @update:model-value="setValue" />
    </template>
  </crud>
</template>

<style scoped>
.dynamic-entity-description {
  max-inline-size: min(18rem, 55vw);
  vertical-align: middle;
}

:global(.dynamic-entity-description-tooltip) {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.validation-errors {
  max-height: min(22vh, 12rem);
  overflow-y: auto;
}
</style>
