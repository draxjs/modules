<script setup lang="ts">
import {useI18n} from "vue-i18n";
import {formatDateTime} from "@drax/common-front"
import {Crud} from "@drax/crud-vue";
import {useIdentityCrudStore} from "../../stores/IdentityCrudStore"

const {t} = useI18n()
const identityCrudStore = useIdentityCrudStore();
</script>

<template>
  <crud :entity="identityCrudStore.tenantCrud">
    <template v-slot:item.active="{value}">{{ t(value ? 'tenant.field.active' : 'common.inactive') }}</template>
    <template v-slot:item.createdAt="{value}">{{formatDateTime(value)}}</template>
    <template v-slot:item.updatedAt="{value}">{{formatDateTime(value)}}</template>
  </crud>
</template>

<style scoped>

</style>
