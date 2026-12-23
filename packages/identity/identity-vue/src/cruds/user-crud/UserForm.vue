<script setup lang="ts">
import {useFormUtils, useCrudStore} from "@drax/crud-vue";
import {computed, ref, watchEffect} from "vue";
import {type IRole, TenantPolicy} from "@drax/identity-share";
import {useI18nValidation} from "@drax/common-vue";
import RoleCombobox from "../../combobox/RoleCombobox.vue";
import TenantCombobox from "../../combobox/TenantCombobox.vue";
import {useAuth} from "../../composables/useAuth";
import {useAuthStore} from "../../stores/AuthStore";
import {useI18n} from "vue-i18n";
import {useIdentityCrudStore} from "../../stores/IdentityCrudStore";
import PasswordPolicyInput from "../../components/PasswordPolicy/PasswordPolicyInput.vue";

const {$ta} = useI18nValidation()
const {t, te} = useI18n()
const {hasPermission} = useAuth()
const authStore = useAuthStore()


const valueModel = defineModel({type: [Object]})

const emit = defineEmits(['submit', 'cancel'])

const identityCrudStore = useIdentityCrudStore()
const entity = identityCrudStore.userCrud

const store = useCrudStore(entity.name)
const enablePassword = store.operation === 'create'


const valid = ref()
const formRef = ref()

const isTenantEnabled = import.meta.env.VITE_DRAX_TENANT === 'ENABLE'
const creationTenant = computed(() => isTenantEnabled && store.operation === 'create'
    ? authStore.authUser?.tenant
    : undefined)


const roles = ref<IRole[]>([])
const tenantPolicy = computed(() => {
  const role = valueModel.value?.role
  const roleId = role?._id ?? role?.id ?? role
  const selected = roles.value.find(item => (item._id ?? item.id) === roleId) ?? role
  return selected?.tenantPolicy ?? TenantPolicy.Optional
})
const tenantBlocked = computed(() => tenantPolicy.value === TenantPolicy.Forbidden)
const tenantRequired = computed(() => tenantPolicy.value === TenantPolicy.Required)
const tenantLabel = computed(() => t('user.field.tenant') + (tenantRequired.value ? ' *' : ''))
const tenantRules = computed(() => tenantRequired.value
    ? [(value: string | null) => !!value || t('user.persistentTenantRequired')]
    : [])

watchEffect(() => {
  if (tenantBlocked.value && (store.operation === 'create' || store.operation === 'edit')) {
    valueModel.value.tenant = null
  }
})

async function submit() {
  store.resetErrors()

  if (store.operation === 'delete') {
    emit('submit', valueModel.value)
    return
  }

  await formRef.value.validate()
  const tenant = tenantBlocked.value ? null : creationTenant.value?._id ?? valueModel.value.tenant
  if (tenantRequired.value && !tenant) {
    if (!isTenantEnabled || !hasPermission('tenant:manage')) store.setError('user.persistentTenantRequired')
    return
  }
  if (valid.value) {
    emit('submit', {...valueModel.value, tenant})
  } else {
    console.log('Invalid form')
  }
}

function cancel() {
  emit('cancel')
}

const {
  submitColor, readonly
} = useFormUtils(store.operation)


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


let passwordVisibility = ref(false)
const confirmPassword = ref('')

function confirmPasswordRule(value: string) {
  return value === valueModel.value.password || t('validation.password.confirmed')
}

</script>

<template>
  <v-form class="crud-dialog__custom-form" v-model="valid" ref="formRef" @submit.prevent="submit">
    <v-card flat>
      <div class="crud-dialog__custom-form-body">

      <v-alert v-if="valueModel.readonly && store.operation != 'view'" type="warning">
        {{ t('role.field.readonly') }}
      </v-alert>

      <v-card-subtitle v-if="valueModel.id">ID: {{ valueModel.id }}</v-card-subtitle>

      <v-card-text v-if="store.error">
        <v-alert color="error">{{ te(store.error) ? t(store.error) : store.error }}</v-alert>
      </v-card-text>

      <v-card-text>

        <v-row>

          <v-col cols="12">
            <v-text-field
                id="name-input"
                :label="t('user.field.name')"
                v-model="valueModel.name"
                prepend-inner-icon="mdi-card-account-details"
                :variant="variant"
                :rules="[v => !!v || t('validation.required')]"
                :error-messages="$ta(store.inputErrors?.name)"
                :readonly="readonly"
            ></v-text-field>
          </v-col>

          <v-col cols="12">
            <v-text-field
                id="username-input"
                :label="t('user.field.username')"
                v-model="valueModel.username"
                prepend-inner-icon="mdi-account-question"
                :variant="variant"
                :rules="[v => !!v || t('validation.required')]"
                autocomplete="new-username"
                :error-messages="$ta(store.inputErrors?.username)"
                :readonly="readonly"
            ></v-text-field>
          </v-col>

          <v-col cols="12">
            <template v-if="enablePassword">


              <PasswordPolicyInput
                  id="password-input"
                  :label="t('user.field.password')"
                  v-model="valueModel.password"
                  :variant="variant"
                  :rules="[v => !!v || t('validation.required')]"
                  autocomplete="new-password"
                  :error-messages="$ta(store.inputErrors?.password)"
                  :readonly="readonly"
              />


            </template>
          </v-col>

          <v-col cols="12">
            <v-text-field
                v-if="enablePassword"
                id="confirm-password-input"
                :label="t('user.field.confirmPassword')"
                v-model="confirmPassword"
                :type="passwordVisibility ? 'text': 'password'"
                :variant="variant"
                :rules="[
                v => !!v || t('validation.required'),
                confirmPasswordRule
            ]"
                prepend-inner-icon="mdi-lock-outline"
                :append-inner-icon="passwordVisibility ? 'mdi-eye-off': 'mdi-eye'"
                @click:append-inner="passwordVisibility = !passwordVisibility"
                autocomplete="new-password"
                :readonly="readonly"
            ></v-text-field>
          </v-col>

          <v-col cols="12">
            <RoleCombobox
                v-model="valueModel.role"
                @loaded="roles = $event"
                :label="t('user.field.role')"
                :variant="variant"
                :rules="[(v:any) => !!v || t('validation.required')]"
                :error-messages="$ta(store.inputErrors?.role)"
                :readonly="readonly"
            ></RoleCombobox>
          </v-col>

          <v-col cols="12">
            <v-select
                v-if="creationTenant"
                :model-value="tenantBlocked ? null : creationTenant._id"
                :disabled="tenantBlocked"
                :items="[creationTenant]"
                item-title="name"
                item-value="_id"
                :label="tenantLabel"
                :required="tenantRequired"
                :rules="tenantRules"
                :variant="variant"
                :error-messages="$ta(store.inputErrors?.tenant)"
                readonly
            />
            <TenantCombobox
                v-else-if="isTenantEnabled && hasPermission('tenant:manage')"
                v-model="valueModel.tenant"
                :disabled="tenantBlocked"
                :label="tenantLabel"
                :required="tenantRequired"
                :rules="tenantRules"
                :variant="variant"
                :error-messages="$ta(store.inputErrors?.tenant)"
                clearable
                :readonly="readonly"
            ></TenantCombobox>
          </v-col>

          <v-col cols="12">
            <v-text-field
                v-model="valueModel.email"
                :variant="variant"
                id="email-input"
                :label="t('user.field.email')"
                prepend-inner-icon="mdi-email"
                :rules="[(v:any) => !!v || t('validation.required')]"
                :error-messages="$ta(store.inputErrors?.email)"
                :readonly="readonly"
            ></v-text-field>
          </v-col>

          <v-col cols="12">
            <v-text-field
                v-model="valueModel.phone"
                :variant="variant"
                id="phone-input"
                :label="t('user.field.phone')"
                prepend-inner-icon="mdi-phone"
                :rules="[(v:any) => !!v || t('validation.required')]"
                :error-messages="$ta(store.inputErrors?.phone)"
                :readonly="readonly"
            ></v-text-field>
          </v-col>

          <v-col cols="12">
            <v-switch
                id="active-input"
                v-model="valueModel.active"
                color="primary"
                :label="t('user.field.active')"
                :true-value="true"
                :false-value="false"
                :readonly="readonly"
            ></v-switch>
          </v-col>
        </v-row>
      </v-card-text>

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
