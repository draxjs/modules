<script setup lang="ts">
import {useFormUtils, useCrudStore} from "@drax/crud-vue";
import {TenantPolicy} from "@drax/identity-share";
import {computed, ref} from "vue";
import {useI18nValidation, IconCombobox, ColorCombobox} from "@drax/common-vue";
import PermissionSelector from "../../components/PermissionSelector/PermissionSelector.vue";
import RoleCombobox from "../../combobox/RoleCombobox.vue";
import {useIdentityCrudStore} from "../../stores/IdentityCrudStore";
import {useI18n} from "vue-i18n";

const {$ta} = useI18nValidation()
const {t, te} = useI18n()

const valueModel = defineModel({type: [Object]})

const emit = defineEmits(['submit', 'cancel'])

const identityCrudStore = useIdentityCrudStore()
const entity = identityCrudStore.roleCrud
const store = useCrudStore(entity.name)

const tenantPolicies = computed(() => Object.values(TenantPolicy).map(value => ({
  value, title: t(`role.tenantPolicy.${value}`)
})))

const valid = ref()
const formRef = ref()


async function submit() {
  store.resetErrors()
  await formRef.value.validate()
  if (valid.value) {
    emit('submit', valueModel.value)
  } else {
    console.log('Invalid form')
  }
}

function cancel() {
  emit('cancel')
}

const variant = computed(() => {
  if (store.operation === 'create') {
    return entity.inputVariantCreate
  } else if (store.operation === 'edit') {
    return entity.inputVariantEdit
  } else if (store.operation === 'delete') {
    return entity.inputVariantDelete
  } else if (store.operation === 'view') {
    return entity.inputVariantView
  }
  return 'outlined'
})

const {
  submitColor, readonly
} = useFormUtils(store.operation)

</script>

<template>


  <v-form class="crud-dialog__custom-form" v-model="valid" ref="formRef" @submit.prevent="submit">
    <v-card flat>
      <div class="crud-dialog__custom-form-body">
      <v-alert v-if="valueModel.readonly && store.operation != 'view'" type="warning">
        {{ t('role.readonly') }}
      </v-alert>

      <template v-if="!valueModel.readonly || store.operation == 'view'">


        <v-card-subtitle v-if="valueModel.id">ID: {{ valueModel.id }}</v-card-subtitle>

        <v-card-text v-if="store.error">
          <v-alert color="error">{{ te(store.error) ? t(store.error) : store.error }}</v-alert>
        </v-card-text>

        <v-card-text>

          <v-text-field
              id="name-input"
              name="name"
              :label="t('role.field.name')"
              v-model="valueModel.name"
              prepend-inner-icon="mdi-card-account-details"
              :variant="variant"
              :error-messages="$ta(store.inputErrors?.name)"
              :rules="[v => !!v || t('validation.required')]"
              density="default"
              :readonly="readonly"
              :clearable="false"
          ></v-text-field>


          <icon-combobox v-model="valueModel.icon"></icon-combobox>
          <color-combobox v-model="valueModel.color"></color-combobox>

          <RoleCombobox
              v-model="valueModel.childRoles"
              label="role.field.childRoles"
              :error-messages="$ta(store.inputErrors?.role)"
              multiple
              :readonly="readonly"
              :variant="variant"
          ></RoleCombobox>

          <v-select
              :model-value="valueModel.tenantPolicy ?? TenantPolicy.Optional"
              @update:model-value="valueModel.tenantPolicy = $event"
              :items="tenantPolicies"
              :label="t('role.field.tenantPolicy')"
              :error-messages="$ta(store.inputErrors?.tenantPolicy)"
              :readonly="readonly"
              :variant="variant"
          />

          <PermissionSelector
              v-model="valueModel.permissions"
              :readonly="readonly"
          ></PermissionSelector>

        </v-card-text>
      </template>

      </div>

      <v-card-actions>
        <v-spacer></v-spacer>
        <v-btn
            variant="text"
            color="grey"
            @click="cancel">
          {{ t('action.cancel') }}
        </v-btn>
        <v-btn
            v-if="!valueModel.readonly && store.operation != 'view'"
            variant="flat"
            :color="submitColor"
            @click="submit"
        >
          {{ store.operation ? t('action.' + store.operation) : t('action.sent') }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-form>
</template>

<style scoped>

</style>
