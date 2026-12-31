<script setup lang="ts">
import type {IDashboard} from "@drax/dashboard-share";
import {onMounted, ref} from "vue";
import DashboardConfig from "../components/DashboardConfig/DashboardConfig.vue";
import {useRoute} from "vue-router";
import {DashboardProvider} from "@drax/dashboard-front";

const route = useRoute()

const identifier = route.params.identifier

const dashboardSelected = ref<IDashboard>()

const loading = ref(false)
const saveError = ref(false)

const findDashboard = async () => {
  try {
    loading.value = true
    const filters = [{field: 'identifier', operator: 'eq', value: identifier}]
    dashboardSelected.value = await DashboardProvider.instance.findOne({filters})
  } catch (error) {
    console.error('Error fetching dashboards:', error)
  } finally {
    loading.value = false
  }
}

const updateDashboard = async () => {
  try {
    if(dashboardSelected?.value){
      loading.value = true
      dashboardSelected.value = await DashboardProvider.instance.update(dashboardSelected.value._id, dashboardSelected?.value)
      saveError.value = false
    }
  } catch (error) {
    saveError.value = true
    console.error('Error updating dashboard:', error)
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  findDashboard()
})
</script>

<template>
  <v-container fluid>

    <v-skeleton-loader :loading="loading"/>
    <dashboard-config v-if="dashboardSelected"
                      v-model="dashboardSelected"
                      @dashboardUpdated="updateDashboard"
    >
      <template v-slot:buttons>
        <v-btn class="mx-3" prepend-icon="mdi-view-dashboard" :href="'/dashboard/view/'+identifier">ver</v-btn>
      </template>

    </dashboard-config>

    <v-snackbar v-model="saveError" color="error" :timeout="8000">
      No se pudo guardar el dashboard. Los últimos cambios se perderán al recargar.
    </v-snackbar>

  </v-container>

</template>

<style scoped>

</style>
