import {computed, toValue} from 'vue'
import type {MaybeRefOrGetter} from 'vue'
import {useEntityStore} from "@drax/crud-vue";
import type {IDashboardCard} from "@drax/dashboard-share";
import type {IDraxCrudProvider, IEntityCrud, IEntityCrudField} from "@drax/crud-share";
import {useI18n} from "vue-i18n";


//Recibe la tarjeta, un ref o un getter. Con un getter, sigue los cambios de la prop
export function useDashboardCard(source: MaybeRefOrGetter<IDashboardCard>) {

    const card = computed<IDashboardCard>(() => toValue(source))


    const store = useEntityStore()
    const {t, te} = useI18n()

    const cardEntity = computed<IEntityCrud>(() => {
        if(card.value.entityInstance){
            return card.value.entityInstance
        }
        const entityInstance =  store.getEntities.find((entity: IEntityCrud) => entity.name === card.value.entity)
        if(!entityInstance){
            throw new Error(`Entity "${card.value.entity}" not found in entities DashboardStore`)
        }
        return entityInstance
    })

    const cardEntityFields = computed<IEntityCrudField[]>(() => {
        return cardEntity.value?.fields
    })

    const cardEntityProvider = computed<IDraxCrudProvider<any,any,any>>(() => {
        return cardEntity.value?.provider || null
    })

    const groupByHeaders = computed(() => {
        const headers =  card.value?.groupBy?.fields.map((field: string) => {
            return {
                title: te(`${card.value.entity.toLowerCase()}.field.${field}`)
                    ? t(`${card.value.entity.toLowerCase()}.field.${field}`)
                    : field,
                key: field,
                align: 'start' as const
            }
        }) || []
        return [
           ...headers,
            {title: t('crud.groupBy.count'), key: 'count', align: 'end' as const }
        ]
    })


    const paginateHeaders = computed(() => {
        return  card.value?.paginate?.columns.map((field: string) => {
            return {
                title: te(`${card.value.entity.toLowerCase()}.field.${field}`)
                    ? t(`${card.value.entity.toLowerCase()}.field.${field}`)
                    : field,
                key: field,
                align: 'start' as const
            }
        }) || []
    })

    const fetchGroupByData = async function () {
        if(cardEntityProvider && cardEntityProvider?.value?.groupBy){
            const filters = card.value.filters
            const fields = card.value.groupBy?.fields
            const dateFormat = card.value.groupBy?.dateFormat
            const data = await cardEntityProvider.value.groupBy({filters, fields, dateFormat})
            return data
        }
    }

    const fetchPaginateData = async function () {
        if(cardEntityProvider?.value?.paginate){
            const filters = card.value.filters
            const page = 1
            const limit = 10
            const orderBy = card.value.paginate?.orderBy || undefined
            const order = (orderBy && card.value.paginate?.order || undefined) as 'asc' | 'desc' | undefined
            const data = await cardEntityProvider.value.paginate({page, limit, filters, orderBy, order})
            return data
        }
    }



    return {
        fetchGroupByData,
        fetchPaginateData,
        groupByHeaders,
        paginateHeaders,
        cardEntity,
        cardEntityFields,
        cardEntityProvider
    }
}
