<script setup lang="ts">
import type {PropType} from "vue";
import type {IDashboardCard} from "@drax/dashboard-share";
import {useDashboardCard} from "../../composables/UseDashboardCard";
import PaginateTableRender from "./renders/PaginateTableRender.vue";
import {ref, onMounted, watch} from "vue";
import type {IDraxPaginateResult} from "@drax/crud-share";


const {card} = defineProps({
  card: {type: Object as PropType<IDashboardCard>, required: true},
})

const {fetchPaginateData, cardEntityFields, paginateHeaders} = useDashboardCard(() => card)

const data = ref<IDraxPaginateResult<any>>()

let lastRequest = 0

const loadData = async () => {
  const request = ++lastRequest
  const result = await fetchPaginateData()
  //Una respuesta lenta no debe pisar a la de una consulta posterior
  if (request === lastRequest) {
    data.value = result
  }
}

onMounted(async ()=> {
  await loadData()
})

watch(() => card, async () => {
  await loadData()
}, { deep: true })

</script>

<template>
  <paginate-table-render
                          :data="data"
                          :fields="cardEntityFields"
                          :headers="paginateHeaders"
  />
</template>

<style scoped>

</style>
