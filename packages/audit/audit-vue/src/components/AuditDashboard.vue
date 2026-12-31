<script setup lang="ts">
import {DashboardView} from "@drax/dashboard-vue"
import {createAuditDashboard} from "../dashboards/AuditDashboard"
import {computed, ref} from "vue"
import {useI18n} from "vue-i18n"
import { VDateInput } from 'vuetify/labs/VDateInput'
import type {IDashboardBase} from "@drax/dashboard-share";
import type {IDraxFieldFilter} from "@drax/crud-share";

const {t} = useI18n()

const today = new Date()
const from = ref<Date | null>(new Date(today.getFullYear(), today.getMonth(), 1))
const to = ref<Date | null>(today)

//El selector devuelve la medianoche del dia elegido: sin esto, ese dia queda afuera
function endOfDay(date: Date): Date {
  const end = new Date(date)
  end.setHours(23, 59, 59, 999)
  return end
}

const dashboard = computed<IDashboardBase>(() => {
  const filters: IDraxFieldFilter[] = []
  if (from.value) filters.push({field: "createdAt", operator: "gte", value: from.value})
  if (to.value) filters.push({field: "createdAt", operator: "lte", value: endOfDay(to.value)})

  const base = createAuditDashboard(t)
  return {...base, cards: base.cards?.map(card => ({...card, filters}))}
})

</script>

<template>
  <v-container>
    <v-row>
      <v-col cols="6">
        <v-date-input v-model="from" :label="t('audit.from')"></v-date-input>
      </v-col>
      <v-col cols="6">
        <v-date-input v-model="to" :label="t('audit.to')"></v-date-input>
      </v-col>


    </v-row>
    <dashboard-view :dashboard="dashboard"></dashboard-view>
  </v-container>
</template>

<style scoped>

</style>
