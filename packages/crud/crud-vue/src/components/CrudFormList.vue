<script setup lang="ts">
import {computed, type PropType, ref} from "vue";
import CrudFormField from "./CrudFormField.vue";
import type {IEntityCrud, IEntityCrudField} from "@drax/crud-share";
import {useI18n} from "vue-i18n";
import {useCrudStore} from "../stores/UseCrudStore";
import {useDisplay} from "vuetify"
import {normalizeFieldValue} from "../helpers/NormalizeFieldValue";
import {createFormDefaults} from "../helpers/CrudFormDefaults";


const {t, te} = useI18n()
const valueModel = defineModel({type: Array, default: () => []});

const {field, fieldPath, entity, readonly} = defineProps({
  entity: {type: Object as PropType<IEntityCrud>, required: true},
  field: {type: Object as PropType<IEntityCrudField>, required: true},
  fieldPath: {type: String, default: '', required: false},
  readonly: {type: Boolean, default: false},
  hideDetails: {type: Boolean, default: false},
  singleLine: {type: Boolean, default: false},
  clearable: {type: Boolean, default: true},
  density: {type: String as PropType<'comfortable' | 'compact' | 'default'>, default: 'default'},
  variant: {
    type: String as PropType<'underlined' | 'outlined' | 'filled' | 'solo' | 'solo-inverted' | 'solo-filled' | 'plain'>,
    default: 'filled'
  },
})

const slots = defineSlots<Record<string, (props: Record<string, any>) => any>>()
const fieldSlotNames = computed(() => Object.keys(slots).filter(name => name.startsWith('field.')))
const currentFieldPath = computed(() => fieldPath || field.name)

const store = useCrudStore(entity?.name)
const itemKeys = new WeakMap<object, string>()
let itemKeySequence = 0

function getItemKey(item: any) {
  if (!item || typeof item !== 'object') {
    return String(item)
  }

  if (!itemKeys.has(item)) {
    itemKeys.set(item, `${field.name}-${itemKeySequence++}`)
  }

  return itemKeys.get(item)
}

function newItem() {
  return createFormDefaults(field.objectFields ?? [])
}

function getField(key: string): IEntityCrudField | undefined {
  return field.objectFields ? field.objectFields.find(field => field.name === key) : undefined;
}

function hasField(key: string): boolean {
  return field.objectFields ? field.objectFields.some(field => field.name === key) : false;
}

function getItemFieldValue(item: any, key: string) {
  return item?.[key]
}

function setItemFieldValue(item: any, key: string, value: any, notify = true) {
  item[key] = normalizeFieldValue(getField(key), value)

  if (notify) {
    emit('updateValue')
  }
}

function addItem() {
  const item = newItem()
  const items = valueModel.value
  const index = items?.length ?? 0

  if (items == null) {
    valueModel.value = [item]
  } else {
    items.push(item)
  }

  menuSelect(item, index)
  store.clearFieldInputErrors(field.name)
  emit('updateValue')
}

function removeItem(index: number) {
  const removedItem = valueModel.value[index]
  store.removeArrayItemInputErrors(field.name, index)

  if (indexSelected.value === index) {
    valueModel.value.splice(index, 1);
    syncSelectedItem(undefined)
    emit('updateValue')
    return
  }

  valueModel.value.splice(index, 1);
  syncSelectedItem(itemSelected.value === removedItem ? undefined : itemSelected.value)
  emit('updateValue')
}

const label = computed(() => {
  const i18n = `${entity.name.toLowerCase()}.field.${field.label ? field.label : field.name}`
  return te(i18n) ? t(i18n) : field.label
})

const hasError = computed(() => {
  return (index: number) => {
    const fieldListName = field.name + '.' + index
    return store.hasFieldListInputErrors(fieldListName)
  }

})

const itemSelected = ref()
const indexSelected = ref()

function menuSelect(item: any, index: number) {
  itemSelected.value = item
  indexSelected.value = index
}

const menuMaxHeight = computed(() => {
  return field.menuMaxHeight || '300px'
})

const emit = defineEmits(['updateValue'])

const {xs} = useDisplay()

const dragIndex = ref<number | null>(null)
const dragOverIndex = ref<number | null>(null)

const isSortable = computed(() => {
  return !readonly
})

function getItemTitle(index: number) {
  //@ts-ignore
  return valueModel.value[index]?.[field?.arrayObjectShowField ?? Object.keys(valueModel.value[index] as any)[0]]
}

function syncSelectedItem(item?: any) {
  if (!item) {
    itemSelected.value = undefined
    indexSelected.value = undefined
    return
  }

  const nextIndex = valueModel.value.findIndex(currentItem => currentItem === item)

  if (nextIndex === -1) {
    itemSelected.value = undefined
    indexSelected.value = undefined
    return
  }

  itemSelected.value = item
  indexSelected.value = nextIndex
}

function reorderItems(fromIndex: number, toIndex: number) {
  if (fromIndex === toIndex) {
    return
  }

  const movedItem = valueModel.value[fromIndex]
  const selectedItem = itemSelected.value

  valueModel.value.splice(fromIndex, 1)
  valueModel.value.splice(toIndex, 0, movedItem)
  store.reorderArrayItemInputErrors(field.name, fromIndex, toIndex)

  syncSelectedItem(selectedItem ?? movedItem)
  emit('updateValue')
}

function onDragStart(index: number) {
  if (!isSortable.value) {
    return
  }

  dragIndex.value = index
  dragOverIndex.value = index
}

function onDragEnter(index: number) {
  if (!isSortable.value || dragIndex.value === null) {
    return
  }

  dragOverIndex.value = index
}

function onDrop(index: number) {
  if (!isSortable.value || dragIndex.value === null) {
    return
  }

  reorderItems(dragIndex.value, index)
  clearDragState()
}

function clearDragState() {
  dragIndex.value = null
  dragOverIndex.value = null
}

</script>

<template>
  <v-card :id="`crud-form-list-${field.name}`" class="crud-form-list mt-3" variant="flat" border>

    <v-card-title :id="`crud-form-list-title-${field.name}`" class="crud-form-list__title text-h5">{{ label }}</v-card-title>

    <!--ACCORDION-->
    <v-card-text v-if="field.arrayObjectUI === 'accordion' || xs" :id="`crud-form-list-accordion-${field.name}`" class="crud-form-list__accordion">
      <v-expansion-panels :id="`crud-form-list-accordion-panels-${field.name}`" class="crud-form-list__accordion-panels">
        <v-expansion-panel v-for="(item,index) in valueModel" :key="getItemKey(item)"
                           :id="`crud-form-list-accordion-item-${field.name}-${index}`"
                           :class="['crud-form-list__accordion-item', {'crud-form-list--drag-over': dragOverIndex === index}]"
                           :draggable="isSortable"
                           @dragstart="onDragStart(index)"
                           @dragenter.prevent="onDragEnter(index)"
                           @dragover.prevent
                           @drop.prevent="onDrop(index)"
                           @dragend="clearDragState">

          <v-expansion-panel-title class="crud-form-list__accordion-title">
            <v-icon v-if="isSortable" class="crud-form-list__drag-icon mr-2" size="small">mdi-drag</v-icon>
            <v-chip class="crud-form-list__index-chip mr-2" :color="hasError(index) ? 'red':'teal'">{{ index }}</v-chip>
            {{ getItemTitle(index) }}

            <template v-slot:actions="{expanded}">
              <v-icon class="crud-form-list__expand-icon">{{ expanded ? "mdi-menu-down" : "mdi-menu-up" }}</v-icon>

              <v-btn v-if="!readonly" variant="text" @click="removeItem(index)" density="compact"
                     :id="`crud-form-list-accordion-remove-${field.name}-${index}`"
                     class="crud-form-list__remove-button text-red text--darken-3">
                <v-icon>mdi-close</v-icon>
              </v-btn>
            </template>

          </v-expansion-panel-title>

          <v-expansion-panel-text class="crud-form-list__accordion-content">
            <v-row class="crud-form-list__fields-row">
              <template v-for="key in Object.keys(item as Record<string, any>)" :key="key">
                <v-col :id="`crud-form-list-accordion-field-column-${field.name}-${index}-${key}`" class="crud-form-list__field-column" cols="12">
                  <slot
                      v-if="hasField(key)"
                      :name="`field.${currentFieldPath}.${key}`"
                      v-bind="{
                        field: getField(key),
                        parentField: field,
                        fieldPath: `${currentFieldPath}.${key}`,
                        form: item,
                        modelValue: getItemFieldValue(item, key),
                        setValue: (value: any) => setItemFieldValue(item, key, value),
                        index
                      }"
                  >
                    <crud-form-field
                        :id="`crud-form-list-accordion-field-${field.name}-${index}-${key}`"
                        class="crud-form-list__field"
                        :entity="entity"
                        :field="getField(key)"
                        :field-path="`${currentFieldPath}.${key}`"
                        :model-value="getItemFieldValue(item, key)"
                        @update:model-value="value => setItemFieldValue(item, key, value, false)"
                        :readonly="readonly"
                        :parentField="field.name"
                        :index="index"
                        :density="density"
                        :variant="variant"
                        :clearable="clearable"
                        :hide-details="hideDetails"
                        :single-line="singleLine"
                        @updateValue="$emit('updateValue')"
                    >
                      <template v-for="slotName in fieldSlotNames" :key="slotName" v-slot:[slotName]="slotProps">
                        <slot :name="slotName" v-bind="slotProps" />
                      </template>
                    </crud-form-field>
                  </slot>
                </v-col>
              </template>
            </v-row>

          </v-expansion-panel-text>

        </v-expansion-panel>
        <v-btn v-if="!readonly" :id="`crud-form-list-accordion-add-${field.name}`" icon @click="addItem" class="crud-form-list__add-button text-blue text--darken-3">
          <v-icon>mdi-plus</v-icon>
        </v-btn>

      </v-expansion-panels>
    </v-card-text>

    <!--CHIPS-->
    <v-card-text v-else-if="field.arrayObjectUI === 'chips' " :id="`crud-form-list-chips-${field.name}`" class="crud-form-list__chips">
      <v-row class="crud-form-list__chips-row" dense>
        <v-col cols="12" sm="12" md="12">
          <v-card variant="flat">
            <v-card-text>
              <v-btn v-if="!readonly" :id="`crud-form-list-chips-add-${field.name}`" color="primary" rounded="xl" @click="addItem"
                     class="crud-form-list__chips-add-button text-blue text--darken-3 float-left mt-1 mr-2">
                <v-icon>mdi-plus</v-icon>
                {{ label }}
              </v-btn>


              <v-chip-group :id="`crud-form-list-chip-group-${field.name}`" class="crud-form-list__chip-group" v-model="indexSelected"
                            :style="{ maxHeight: menuMaxHeight, overflowY: 'auto' }"
                            direction="horizontal"

              >

                <v-chip v-for="(item,index) in valueModel" :key="getItemKey(item)"
                        :id="`crud-form-list-chip-${field.name}-${index}`"
                        :value="index" @click="menuSelect(item, index)"
                        :draggable="isSortable"
                        :class="['crud-form-list__chip', {'pr-0': !readonly, 'crud-form-list--drag-over': dragOverIndex === index}]"
                        @dragstart="onDragStart(index)"
                        @dragenter.prevent="onDragEnter(index)"
                        @dragover.prevent
                        @drop.prevent="onDrop(index)"
                        @dragend="clearDragState"
                        label :color="indexSelected === index ? 'primary' : ''"
                >
                  {{ getItemTitle(index) || (index) }}

                  <template v-slot:append>
                    <v-btn v-if="!readonly" variant="text" :id="`crud-form-list-chip-remove-${field.name}-${index}`" class="crud-form-list__chip-remove-button ml-2" density="compact"
                           icon="mdi-close-circle"
                           @click="removeItem(index)"
                    ></v-btn>
                  </template>
                </v-chip>

              </v-chip-group>

            </v-card-text>
          </v-card>
        </v-col>
        <v-col cols="12" sm="12" md="12">
          <v-card v-if="itemSelected" :id="`crud-form-list-chips-fields-card-${field.name}`" class="crud-form-list__chips-fields-card" variant="flat">
            <v-card-text>
              <v-row>
                <template v-for="key in Object.keys(itemSelected as Record<string, any>)" :key="key">
                  <v-col :id="`crud-form-list-chips-field-column-${field.name}-${key}`" class="crud-form-list__field-column" cols="12">
                    <slot
                        v-if="hasField(key)"
                        :name="`field.${currentFieldPath}.${key}`"
                        v-bind="{
                          field: getField(key),
                          parentField: field,
                          fieldPath: `${currentFieldPath}.${key}`,
                          form: itemSelected,
                          modelValue: getItemFieldValue(itemSelected, key),
                          setValue: (value: any) => setItemFieldValue(itemSelected, key, value),
                          index: indexSelected
                        }"
                    >
                      <crud-form-field
                          :id="`crud-form-list-chips-field-${field.name}-${key}`"
                          class="crud-form-list__field"
                          :entity="entity"
                          :field="getField(key)"
                          :field-path="`${currentFieldPath}.${key}`"
                          :model-value="getItemFieldValue(itemSelected, key)"
                          @update:model-value="value => setItemFieldValue(itemSelected, key, value, false)"
                          :readonly="readonly"
                          :parentField="field.name"
                          :index="indexSelected"
                          :density="density"
                          :variant="variant"
                          :clearable="clearable"
                          :hide-details="hideDetails"
                          :single-line="singleLine"
                          @updateValue="$emit('updateValue')"
                      >
                        <template v-for="slotName in fieldSlotNames" :key="slotName" v-slot:[slotName]="slotProps">
                          <slot :name="slotName" v-bind="slotProps" />
                        </template>
                      </crud-form-field>
                    </slot>
                  </v-col>
                </template>
              </v-row>
            </v-card-text>
          </v-card>
        </v-col>
      </v-row>
    </v-card-text>

    <!--MENU-->
    <v-card-text v-else :id="`crud-form-list-menu-${field.name}`" class="crud-form-list__menu">
      <v-row class="crud-form-list__menu-row">
        <v-col cols="12" sm="4" md="3">
          <v-card variant="outlined">
            <v-card-text>
              <v-list :id="`crud-form-list-menu-list-${field.name}`" class="crud-form-list__menu-list" v-model="itemSelected" :style="{ maxHeight: menuMaxHeight, overflowY: 'auto' }">
                <v-list-item v-for="(item,index) in valueModel" :key="getItemKey(item)" rounded="shaped"
                             :id="`crud-form-list-menu-item-${field.name}-${index}`"
                             :class="['crud-form-list__menu-item', {'crud-form-list--drag-over': dragOverIndex === index}]"
                             :value="item" @click="menuSelect(item, index)"
                             :draggable="isSortable"
                             @dragstart="onDragStart(index)"
                             @dragenter.prevent="onDragEnter(index)"
                             @dragover.prevent
                             @drop.prevent="onDrop(index)"
                             @dragend="clearDragState"
                >
                  <template v-slot:append>
                    <v-icon v-if="isSortable" size="small" class="crud-form-list__drag-icon mr-2">mdi-drag</v-icon>
                    <v-btn v-if="!readonly" size="x-small" variant="text" color="red" icon="mdi-delete"
                           :id="`crud-form-list-menu-remove-${field.name}-${index}`"
                           class="crud-form-list__remove-button"
                           @click="removeItem(index)"

                    />
                  </template>
                  <v-list-item-title>
                    <v-chip class="crud-form-list__index-chip mr-2" :color="hasError(index) ? 'red':'teal'">{{ index }}</v-chip>
                    {{ getItemTitle(index) }}
                  </v-list-item-title>
                </v-list-item>

              </v-list>

              <v-btn v-if="!readonly" :id="`crud-form-list-menu-add-${field.name}`" variant="text" @click="addItem" class="crud-form-list__add-button text-blue text--darken-3 float-right my-2">
                <v-icon>mdi-plus</v-icon>
              </v-btn>
            </v-card-text>
          </v-card>
        </v-col>
        <v-col cols="12" sm="8" md="9">
          <v-card v-if="itemSelected" :id="`crud-form-list-menu-fields-card-${field.name}`" class="crud-form-list__menu-fields-card" variant="outlined">
            <v-card-text>
              <v-row>
                <template v-for="key in Object.keys(itemSelected as Record<string, any>)" :key="key">
                  <v-col :id="`crud-form-list-menu-field-column-${field.name}-${key}`" class="crud-form-list__field-column" cols="12">
                    <slot
                        v-if="hasField(key)"
                        :name="`field.${currentFieldPath}.${key}`"
                        v-bind="{
                          field: getField(key),
                          parentField: field,
                          fieldPath: `${currentFieldPath}.${key}`,
                          form: itemSelected,
                          modelValue: getItemFieldValue(itemSelected, key),
                          setValue: (value: any) => setItemFieldValue(itemSelected, key, value),
                          index: indexSelected
                        }"
                    >
                      <crud-form-field
                          :id="`crud-form-list-menu-field-${field.name}-${key}`"
                          class="crud-form-list__field"
                          :entity="entity"
                          :field="getField(key)"
                          :field-path="`${currentFieldPath}.${key}`"
                          :model-value="getItemFieldValue(itemSelected, key)"
                          @update:model-value="value => setItemFieldValue(itemSelected, key, value, false)"
                          :readonly="readonly"
                          :parentField="field.name"
                          :index="indexSelected"
                          :density="density"
                          :variant="variant"
                          :clearable="clearable"
                          :hide-details="hideDetails"
                          :single-line="singleLine"
                          @updateValue="$emit('updateValue')"
                      >
                        <template v-for="slotName in fieldSlotNames" :key="slotName" v-slot:[slotName]="slotProps">
                          <slot :name="slotName" v-bind="slotProps" />
                        </template>
                      </crud-form-field>
                    </slot>
                  </v-col>
                </template>
              </v-row>
            </v-card-text>
          </v-card>
        </v-col>
      </v-row>
    </v-card-text>

  </v-card>

</template>

<style scoped>
.crud-form-list--drag-over {
  outline: 2px dashed rgb(var(--v-theme-primary));
  outline-offset: 2px;
}
</style>
