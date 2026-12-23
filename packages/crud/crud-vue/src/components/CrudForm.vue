<script setup lang="ts">
import {useI18n} from "vue-i18n";
import type {IEntityCrud, IEntityCrudField} from "@drax/crud-share";
import {getItemId} from "../helpers/getItemId";
import CrudFormField from "./CrudFormField.vue";
import {computed, onBeforeUnmount, onMounted, ref, useSlots, watch} from "vue";
import type {PropType} from "vue";
import {useCrudStore} from "../stores/UseCrudStore";
import {useCrud} from "../composables/UseCrud";
import {useAuth} from '@drax/identity-vue'
import type {ValidationRule} from "vuetify";
import {normalizeFieldValue} from "../helpers/NormalizeFieldValue";

const {hasPermission} = useAuth()
const {t, te} = useI18n()


const {entity, showSubmitAndReturn} = defineProps({
  entity: {type: Object as PropType<IEntityCrud>, required: true},
  showSubmitAndReturn: {type: Boolean, default: false},
})

const slots = useSlots()
const fieldSlotNames = computed(() => Object.keys(slots).filter(name => name.startsWith('field.')))

const {onSubmit, onCancel, operation, error, form} = useCrud(entity)

const emit = defineEmits(['created', 'updated', 'deleted', 'viewed', 'canceled', 'saved-and-return'])

const store = useCrudStore(entity?.name)

const formRef = ref()
const availableHeight = ref<string>()
let resizeObserver: ResizeObserver | undefined
let resizeFrame: number | undefined

function updateAvailableHeight() {
  const element = formRef.value?.$el as HTMLElement | undefined
  if (!entity.formActionsFixed || !element || element.closest('.crud-dialog--fixed-actions')) {
    availableHeight.value = undefined
    return
  }

  const viewport = window.visualViewport
  const viewportBottom = viewport ? viewport.height + viewport.offsetTop : window.innerHeight
  const top = element.getBoundingClientRect().top
  availableHeight.value = `${Math.max(0, viewportBottom - top - 16)}px`
}

function scheduleHeightUpdate() {
  if (resizeFrame !== undefined) {
    cancelAnimationFrame(resizeFrame)
  }
  resizeFrame = requestAnimationFrame(() => {
    resizeFrame = undefined
    updateAvailableHeight()
  })
}

onMounted(() => {
  updateAvailableHeight()
  const parent = formRef.value?.$el?.parentElement
  if (parent && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(scheduleHeightUpdate)
    resizeObserver.observe(parent)
  }
  window.addEventListener('resize', scheduleHeightUpdate)
  window.visualViewport?.addEventListener('resize', scheduleHeightUpdate)
})

watch(() => entity.formActionsFixed, updateAvailableHeight, {flush: 'post'})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  window.removeEventListener('resize', scheduleHeightUpdate)
  window.visualViewport?.removeEventListener('resize', scheduleHeightUpdate)
  if (resizeFrame !== undefined) {
    cancelAnimationFrame(resizeFrame)
  }
})

const tabSelected = ref()
const menuSelected = ref<string>()

const fields = computed(() => {
  if (operation.value === 'create') {
    return entity.createFields
  } else if (operation.value === 'edit') {
    return entity.updateFields
  } else if (operation.value === 'delete') {
    return entity.deleteFields
  } else if (operation.value === 'view') {
    return entity.viewFields
  }
  return []
})


const aFields = computed(() => {
  return fields.value.filter((field: IEntityCrudField) => !field.permission || hasPermission(field.permission))
})

const generalFields = computed(() => {
  return aFields.value.filter((field: IEntityCrudField) => !field.groupTab && !field.groupMenu && !field.groupSection)
})

const tabFields = computed(() => {
  return (tab: string): IEntityCrudField[] => aFields.value.filter((field: IEntityCrudField) => field.groupTab === tab)
})

const menuFields = computed(() => {
  return (menu: string | null): IEntityCrudField[] => aFields.value.filter((field: IEntityCrudField) => field.groupMenu === menu)
})

const sectionFields = computed(() => {
  return (section: string): IEntityCrudField[] => aFields.value.filter((field: IEntityCrudField) => field.groupSection === section)
})

const menuMaxHeight = computed(() => {
  return entity.menuMaxHeight || '300px'
})

function getFieldModelValue(fieldName: string) {
  return form.value[fieldName]
}

function setFieldModelValue(field: IEntityCrudField, value: any) {
  form.value[field.name] = normalizeFieldValue(field, value)
}

async function submitForm(returnAfterSubmit = false) {
  store.resetErrors()

  if (['create', 'edit'].includes(operation.value)) {
    const {valid, errors} = await formRef.value.validate()
    if (!valid) {
      console.log('Invalid form', errors)
      return
    }
  }

  let result = await onSubmit(form.value)

  switch (result.status) {
    case "created":
      emit("created", result.item)
      if (returnAfterSubmit) {
        emit("saved-and-return", result.item)
      }
      break
    case "updated":
      emit("updated", result.item)
      if (returnAfterSubmit) {
        emit("saved-and-return", result.item)
      }
      break
    case "deleted":
      emit("deleted")
      break
    case "viewed":
      emit("viewed")
      break
  }

}

async function submit() {
  await submitForm()
}

async function submitAndReturn() {
  await submitForm(true)
}

function cancel() {
  onCancel()
  emit('canceled')
}


const variant = computed(() => {
  if (operation.value === 'create') {
    return entity.inputVariantCreate
  } else if (operation.value === 'edit') {
    return entity.inputVariantEdit
  } else if (operation.value === 'delete') {
    return entity.inputVariantDelete
  } else if (operation.value === 'view') {
    return entity.inputVariantView
  }
  return 'outlined'
})

const tabInputErrors = computed(() => {
      return (tab:string) => {
        return tabFields.value(tab).some((field: IEntityCrudField) => store.getFieldInputErrors(field.name).length > 0)
      }
    }
)

const menuInputErrors = computed(() => {
      return (tab:string) => {
        return menuFields.value(tab).some((field: IEntityCrudField) => store.getFieldInputErrors(field.name).length > 0)
      }
    }
)

const sectionInputErrors = computed(() => {
  return (section: string) => {
    return sectionFields.value(section).some((field: IEntityCrudField) => store.getFieldInputErrors(field.name).length > 0)
  }
})

function rules(fieldName: string): ValidationRule[] | undefined {
  return entity.getRule(fieldName)?.map(rule => (value: unknown) => {
    const result = rule(value)
    return typeof result === 'string' && result.startsWith('validation.') && te(result) ? t(result) : result
  })
}

const onInput = computed(() => {
  return (fieldName: string) => {
    return entity?.getOnInput(fieldName) as Function || undefined
  }
})

const onlyView = computed(()=> {
  return ['delete','view'].includes(operation?.value)
})

</script>

<template>
  <v-form id="crud-form" class="crud-form" :class="{'crud-form--fixed-actions': entity.formActionsFixed}"
          :style="{'--crud-form-available-height': availableHeight}" ref="formRef" @submit.prevent>
    <v-card id="crud-form-card" class="crud-form__card" flat>

      <div class="crud-form__body">
      <v-card-subtitle v-if="getItemId(form)" id="crud-form-id" class="crud-form__id">ID: {{ getItemId(form) }}</v-card-subtitle>

      <v-card-text v-if="error" id="crud-form-error-content" class="crud-form__error-content">
        <v-alert id="crud-form-error-alert" class="crud-form__error-alert" color="error">{{ te(error) ? t(error) : error }}</v-alert>
      </v-card-text>

      <v-card-text id="crud-form-content" class="crud-form__content">

        <!--GENERAL-->
        <v-row id="crud-form-general-fields" class="crud-form__general-fields">
          <v-col
              v-for="field in generalFields"
              :key="field.name"
              :id="`crud-form-general-field-column-${field.name}`"
              class="crud-form__general-field-column"
              :cols="field.cols ? field.cols : 12"
              :sm="field.sm ? field.sm : undefined"
              :md="field.md ? field.md : undefined"
              :lg="field.lg ? field.lg : undefined"
              :xl="field.xl ? field.xl : undefined"
          >
            <slot
                :name="`field.${field.name}`"
                v-bind="{
                  field,
                  form,
                  modelValue: getFieldModelValue(field.name),
                  setValue: (value: any) => setFieldModelValue(field, value)
                }"
            >

              <crud-form-field
                  :id="`crud-form-general-field-${field.name}`"
                  class="crud-form__general-field"
                  :field="field"
                  :entity="entity"
                  v-model="form[field.name]"
                  :clearable="false"
                  :readonly="onlyView || field.readonly"
                  :variant="variant"
                  :prepend-inner-icon="field?.prependInnerIcon"
                  :prepend-icon="field?.prependIcon"
                  :append-icon="field?.appendIcon"
                  :append-inner-icon="field?.appendInnerIcon"
                  :preview="field?.preview"
                  :previewHeight="field?.previewHeight"
                  :rules="rules(field.name)"
                  :on-input="onInput(field.name)"
                  :hint="field.hint"
                  :persistent-hint="field.persistentHint"
                  :placeholder="field.placeholder"
                  :persistent-placeholder="field.persistentPlaceholder"
              >
                <template v-for="slotName in fieldSlotNames" :key="slotName" v-slot:[slotName]="slotProps">
                  <slot :name="slotName" v-bind="slotProps" />
                </template>
              </crud-form-field>
            </slot>

          </v-col>
        </v-row>

        <!--TAB-->
        <v-card id="crud-form-tabs-card" class="crud-form__tabs-card mt-4" variant="outlined" v-if="entity.tabs && entity.tabs.length > 0">

            <v-tabs id="crud-form-tabs" class="crud-form__tabs" v-model="tabSelected">
              <v-tab v-for="tab in entity.tabs" :id="`crud-form-tab-${tab}`" class="crud-form__tab" :value="tab" :key="tab">
                <span :id="`crud-form-tab-label-${tab}`" :class="['crud-form__tab-label', tabInputErrors(tab) ? 'text-red' : '']">
                {{ te(entity.i18nName+".tabs."+tab) ? t(entity.i18nName+".tabs."+tab) : tab }}
                </span>
              </v-tab>
            </v-tabs>
          <v-card-text id="crud-form-tabs-content" class="crud-form__tabs-content">
            <v-tabs-window id="crud-form-tabs-window" class="crud-form__tabs-window" v-model="tabSelected">
              <v-tabs-window-item v-for="tab in entity.tabs" :id="`crud-form-tab-panel-${tab}`" class="crud-form__tab-panel" :value="tab">
                <v-row class="crud-form__tab-fields pt-3">
                  <v-col
                      v-for="field in tabFields(tab)"
                      :key="field.name"
                      :id="`crud-form-tab-field-column-${tab}-${field.name}`"
                      class="crud-form__tab-field-column"
                      :cols="field.cols ? field.cols : 12"
                      :sm="field.sm ? field.sm : undefined"
                      :md="field.md ? field.md : undefined"
                      :lg="field.lg ? field.lg : undefined"
                      :xl="field.xl ? field.xl : undefined"
                  >
                    <slot
                        :name="`field.${field.name}`"
                        v-bind="{
                          field,
                          form,
                          modelValue: getFieldModelValue(field.name),
                          setValue: (value: any) => setFieldModelValue(field, value)
                        }"
                    >



                      <crud-form-field
                          :id="`crud-form-tab-field-${tab}-${field.name}`"
                          class="crud-form__tab-field"
                          :field="field"
                          :entity="entity"
                          v-model="form[field.name]"
                          :clearable="false"
                          :readonly="onlyView || field.readonly"
                          :variant="variant"
                          :prepend-inner-icon="field?.prependInnerIcon"
                          :prepend-icon="field?.prependIcon"
                          :append-icon="field?.appendIcon"
                          :append-inner-icon="field?.appendInnerIcon"
                          :rules="rules(field.name)"
                          :on-input="onInput(field.name)"
                          :hint="field.hint"
                          :persistent-hint="field.persistentHint"
                          :placeholder="field.placeholder"
                          :persistent-placeholder="field.persistentPlaceholder"
                      >
                        <template v-for="slotName in fieldSlotNames" :key="slotName" v-slot:[slotName]="slotProps">
                          <slot :name="slotName" v-bind="slotProps" />
                        </template>
                      </crud-form-field>
                    </slot>

                  </v-col>
                </v-row>
              </v-tabs-window-item>
            </v-tabs-window>
          </v-card-text>
        </v-card>

        <!--MENU-->
        <v-row v-if="entity.menus && entity.menus.length > 0" id="crud-form-menu-layout" class="crud-form__menu-layout">
          <v-col id="crud-form-menu-nav-column" class="crud-form__menu-nav-column" cols="12" sm="4" md="3">
            <v-card id="crud-form-menu-nav-card" class="crud-form__menu-nav-card" variant="outlined">
              <v-card-text id="crud-form-menu-nav-content" class="crud-form__menu-nav-content" :style="{ maxHeight: menuMaxHeight, overflowY: 'auto' }">
                <v-list id="crud-form-menu-list" class="crud-form__menu-list" v-model="menuSelected">
                  <v-list-item v-for="menu in entity.menus" :id="`crud-form-menu-item-${menu}`" class="crud-form__menu-item" rounded="shaped" :value="menu" @click="menuSelected = menu">
                    <v-list-item-title class="crud-form__menu-item-title">
                    <span :id="`crud-form-menu-label-${menu}`" :class="['crud-form__menu-label', menuInputErrors(menu) ? 'text-red' : '']">
                        {{ te(entity.i18nName + ".tabs." + menu) ? t(entity.i18nName + ".tabs." + menu) : menu }}
                      </span>

                    </v-list-item-title>
                  </v-list-item>
                </v-list>
              </v-card-text>
            </v-card>
          </v-col>
          <v-col id="crud-form-menu-fields-column" class="crud-form__menu-fields-column" cols="12" sm="8" md="9">
            <v-card v-if="menuSelected" id="crud-form-menu-fields-card" class="crud-form__menu-fields-card" variant="outlined">
              <v-card-text id="crud-form-menu-fields-content" class="crud-form__menu-fields-content">
                <v-row id="crud-form-menu-fields" class="crud-form__menu-fields">
                  <v-col
                      v-for="field in menuFields(menuSelected)"
                      :key="field.name"
                      :id="`crud-form-menu-field-column-${menuSelected}-${field.name}`"
                      class="crud-form__menu-field-column"
                      :cols="field.cols ? field.cols : 12"
                      :sm="field.sm ? field.sm : undefined"
                      :md="field.md ? field.md : undefined"
                      :lg="field.lg ? field.lg : undefined"
                      :xl="field.xl ? field.xl : undefined"
                  >
                    <slot
                        :name="`field.${field.name}`"
                        v-bind="{
                          field,
                          form,
                          modelValue: getFieldModelValue(field.name),
                          setValue: (value: any) => setFieldModelValue(field, value)
                        }"
                    >
                      <crud-form-field
                          :id="`crud-form-menu-field-${menuSelected}-${field.name}`"
                          class="crud-form__menu-field"
                          :field="field"
                          :entity="entity"
                          v-model="form[field.name]"
                          :clearable="false"
                          :readonly="['delete','view'].includes(operation) || field.readonly"
                          :variant="variant"
                          :prepend-inner-icon="field?.prependInnerIcon"
                          :prepend-icon="field?.prependIcon"
                          :append-icon="field?.appendIcon"
                          :append-inner-icon="field?.appendInnerIcon"
                          :rules="rules(field.name)"
                          :on-input="onInput(field.name)"
                          :hint="field.hint"
                          :persistent-hint="field.persistentHint"
                          :placeholder="field.placeholder"
                          :persistent-placeholder="field.persistentPlaceholder"
                      >
                        <template v-for="slotName in fieldSlotNames" :key="slotName" v-slot:[slotName]="slotProps">
                          <slot :name="slotName" v-bind="slotProps" />
                        </template>
                      </crud-form-field>
                    </slot>

                  </v-col>
                </v-row>
              </v-card-text>
            </v-card>
          </v-col>
        </v-row>

        <v-card
            v-for="section in entity.sections"
            :key="section"
            :id="`crud-form-section-card-${section}`"
            class="crud-form__section-card mt-4"
            variant="outlined"
        >
          <v-card-title
              :id="`crud-form-section-title-${section}`"
              :class="['crud-form__section-title', sectionInputErrors(section) ? 'text-red' : '']"
          >
            {{ te(entity.i18nName + '.sections.' + section) ? t(entity.i18nName + '.sections.' + section) : section }}
          </v-card-title>
          <v-card-text :id="`crud-form-section-content-${section}`" class="crud-form__section-content">
            <v-row :id="`crud-form-section-fields-${section}`" class="crud-form__section-fields">
              <v-col
                  v-for="field in sectionFields(section)"
                  :key="field.name"
                  :id="`crud-form-section-field-column-${section}-${field.name}`"
                  class="crud-form__section-field-column"
                  :cols="field.cols ? field.cols : 12"
                  :sm="field.sm ? field.sm : undefined"
                  :md="field.md ? field.md : undefined"
                  :lg="field.lg ? field.lg : undefined"
                  :xl="field.xl ? field.xl : undefined"
              >
                <slot
                    :name="`field.${field.name}`"
                    v-bind="{
                      field,
                      form,
                      modelValue: getFieldModelValue(field.name),
                      setValue: (value: any) => setFieldModelValue(field, value)
                    }"
                >
                  <crud-form-field
                      :id="`crud-form-section-field-${section}-${field.name}`"
                      class="crud-form__section-field"
                      :field="field"
                      :entity="entity"
                      v-model="form[field.name]"
                      :clearable="false"
                      :readonly="onlyView || field.readonly"
                      :variant="variant"
                      :prepend-inner-icon="field?.prependInnerIcon"
                      :prepend-icon="field?.prependIcon"
                      :append-icon="field?.appendIcon"
                      :append-inner-icon="field?.appendInnerIcon"
                      :preview="field?.preview"
                      :previewHeight="field?.previewHeight"
                      :rules="rules(field.name)"
                      :on-input="onInput(field.name)"
                      :hint="field.hint"
                      :persistent-hint="field.persistentHint"
                      :placeholder="field.placeholder"
                      :persistent-placeholder="field.persistentPlaceholder"
                  >
                    <template v-for="slotName in fieldSlotNames" :key="slotName" v-slot:[slotName]="slotProps">
                      <slot :name="slotName" v-bind="slotProps" />
                    </template>
                  </crud-form-field>
                </slot>
              </v-col>
            </v-row>
          </v-card-text>
        </v-card>

      </v-card-text>

      </div>

      <v-card-actions id="crud-form-actions" class="crud-form__actions">
        <v-spacer></v-spacer>
        <v-btn id="crud-form-cancel-button" variant="text" :class="['crud-form__cancel-button', entity.cancelBtnFormClass]" @click="cancel">
          {{ operation == 'view' ? t('action.close') : t('action.cancel') }}
        </v-btn>
        <v-btn id="crud-form-submit-button" variant="flat" v-if="operation != 'view'" :class="['crud-form__submit-button', entity.submitBtnFormClass]" @click="submit" :loading="store.loading">
          {{ operation ? t('action.'+operation) : t('action.sent') }}
        </v-btn>
        <v-btn
            id="crud-form-submit-and-return-button"
            variant="flat"
            v-if="showSubmitAndReturn && ['create', 'edit'].includes(operation || '')"
            :class="['crud-form__submit-and-return-button', entity.submitBtnFormClass]"
            @click="submitAndReturn"
            :loading="store.loading"
        >
          {{ te('action.saveAndReturn') ? t('action.saveAndReturn') : 'Guardar y volver' }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-form>
</template>

<style scoped>
.crud-form--fixed-actions {
  display: flex;
  flex-direction: column;
  height: var(--crud-form-available-height, 100dvh);
  min-height: 0;
  overflow: hidden;
}

.crud-form--fixed-actions > .crud-form__card {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}

.crud-form--fixed-actions .crud-form__body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
}

.crud-form--fixed-actions .crud-form__actions {
  flex: 0 0 auto;
  flex-wrap: wrap;
}

</style>
