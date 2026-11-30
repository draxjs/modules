<script setup lang="ts">
import {computed} from "vue";
import type {PropType} from "vue";
import type {IEntityCrud, IEntityCrudOperation} from "@drax/crud-share";
const dialog = defineModel({type: Boolean, default: false})
import {useI18n} from "vue-i18n";
const {t,te} = useI18n()

const {operation,entity } = defineProps({
  entity: {type: Object as PropType<IEntityCrud>, required: true},
  operation: {type: String as PropType<IEntityCrudOperation>},
  fullscreen: {type: Boolean, default: undefined},
  maxWidth: {type: String, default: undefined},
})

defineEmits(
    ['submit', 'close']
)

const title = computed(() => {



  if(te('operation.'+operation)){
    const entityNameLocale = t(entity.name.toLowerCase()+'.entity')
    return t('operation.'+operation,{entity: entityNameLocale })
  }else{
    return operation
  }
})

</script>

<template>
  <v-dialog id="crud-dialog" class="crud-dialog" v-model="dialog"
            :class="{'crud-dialog--fixed-actions': entity.formActionsFixed}"
            :z-index="entity.dialogZindex"
            :fullscreen="fullscreen === undefined ?  entity.dialogFullscreen : fullscreen"
            :max-width="maxWidth === undefined ? entity.dialogMaxWidth : maxWidth"
  >
    <v-card id="crud-dialog-card" class="crud-dialog__card">
      <v-toolbar id="crud-dialog-toolbar" class="crud-dialog__toolbar">
        <v-toolbar-title id="crud-dialog-title" class="crud-dialog__title flex-grow-0">{{title}}</v-toolbar-title>
        <slot name="toolbar-actions"></slot>
        <v-spacer></v-spacer>
        <v-btn id="crud-dialog-close-button" class="crud-dialog__close-button" icon="mdi-close" :aria-label="t('action.close')" @click="dialog = false" />
      </v-toolbar>
      <v-card-text id="crud-dialog-content" class="crud-dialog__content">
        <slot></slot>
      </v-card-text>
    </v-card>

  </v-dialog>
</template>

<style scoped>
.crud-dialog--fixed-actions .crud-dialog__card {
  height: calc(100dvh - 48px);
  min-height: 0;
  overflow: hidden;
}

.crud-dialog--fixed-actions.v-dialog--fullscreen .crud-dialog__card {
  height: 100dvh;
}

.crud-dialog--fixed-actions .crud-dialog__toolbar {
  flex: 0 0 auto;
}

.crud-dialog--fixed-actions .crud-dialog__content {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}

.crud-dialog--fixed-actions .crud-dialog__content :deep(.crud-form--fixed-actions) {
  flex: 1 1 auto;
  height: auto;
  min-height: 0;
}

/* Slotted forms keep their own fields and actions, but share the dialog layout.
   Wrap all content before v-card-actions in crud-dialog__custom-form-body. */
.crud-dialog--fixed-actions .crud-dialog__content :deep(.crud-dialog__custom-form) {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}

.crud-dialog--fixed-actions .crud-dialog__content :deep(.crud-dialog__custom-form > .v-card) {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}

.crud-dialog--fixed-actions .crud-dialog__content :deep(.crud-dialog__custom-form-body) {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
}

.crud-dialog--fixed-actions .crud-dialog__content :deep(.crud-dialog__custom-form > .v-card > .v-card-actions) {
  flex: 0 0 auto;
  flex-wrap: wrap;
}

</style>
