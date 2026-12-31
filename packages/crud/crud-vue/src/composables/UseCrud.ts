import type {
    IDraxFieldFilter,
    IDraxPaginateResult,
    IEntityCrud,
    IEntityCrudField,
    IEntityCrudFilter,
    IEntityCrudOperation
} from "@drax/crud-share";
import {useCrudStore} from "../stores/UseCrudStore";
import {computed, nextTick, toRaw, watch} from "vue";
import getItemId from "../helpers/getItemId";
import {useI18n} from "vue-i18n";
import {useRouter} from "vue-router";
import {createCrudFilterValue, expandRangeFilters} from "../helpers/CrudRangeFilters";
import {castDateValue} from "../helpers/CastDateValue";
import {initializeFormDefaults} from "../helpers/CrudFormDefaults";


export type FormJsonError = 'syntax' | 'arrayRoot' | 'objectRequired'

function emptyRecord(fields: IEntityCrudField[]): Record<string, unknown> {
    return Object.fromEntries(fields.filter(field => field.type !== 'id' && field.name !== '_id').map(field => {
        if (field.type === 'object') return [field.name, emptyRecord(field.objectFields ?? [])]
        if (field.type === 'record') return [field.name, {}]
        if (field.type.startsWith('array.')) return [field.name, []]
        return [field.name, null]
    }))
}

export function useCrud(entity: IEntityCrud) {

    const store = useCrudStore(entity?.name)
    const navigationOperations = (entity as IEntityCrud & {
        navigationOperations?: Exclude<IEntityCrudOperation, null>[]
    }).navigationOperations ?? ['view']

    const router = useRouter();

    const {t: $t, te: $te} = useI18n()

    const isDynamicFiltersEnable = computed(() => {
        return entity.isFilterable && entity.dynamicFiltersEnable && store.dynamicFiltersEnable
    })

    const exportError = computed({
        get() {
            return store.exportError
        }, set(value) {
            store.setExportError(value)
        }
    })

    const paginationError = computed({
        get() {
            return store.paginationError
        }, set(value) {
            store.setPaginationError(value)
        }
    })

    const dialog = computed({
        get() {
            return store.dialog
        }, set(value) {
            store.setDialog(value)
        }
    })

    const currentViewIndex = computed({
        get() {
            return store.currentViewIndex
        }, set(value) {
            store.setCurrentViewIndex(value)
        }
    })

    const canNavigateItems = computed(() => {
        return operation.value !== null && navigationOperations.includes(operation.value)
    })

    const operation = computed({
        get() {
            return store.operation
        }, set(value) {
            store.setOperation(value)
        }
    })

    const getOperation = computed(() => {
        return store.operation
    })

    const setOperation = (operation: IEntityCrudOperation) => {
        store.setOperation(operation)
    }

    const form = computed({
        get() {
            return store.form
        }, set(value) {
            store.setForm(value)
        }
    })

    const getForm = computed(() => {
        return store.form
    })

    const setForm = (form: any) => {
        store.setForm(form)
    }

    const formValid = computed({
        get() {
            return store.formValid
        }, set(value) {
            store.setFormValid(value)
        }
    })

    const notify = computed({
        get() {
            return store.notify
        }, set(value) {
            store.setNotify(value)
        }
    })

    const error = computed({
        get() {
            return store.error
        }, set(value) {
            store.setError(value)
        }
    })

    const message = computed({
        get() {
            return store.message
        }, set(value) {
            store.setMessage(value)
        }
    })

    const loading = computed({
        get() {
            return store.loading
        }, set(value) {
            store.setLoading(value)
        }
    })

    const itemsPerPage = computed({
        get() {
            return store.itemsPerPage
        }, set(value) {
            store.setItemsPerPage(value)
        }
    })

    const page = computed({
        get() {
            return store.page
        }, set(value) {
            store.setPage(value)
        }
    })

    const sortBy = computed({
        get() {
            return store.sortBy
        }, set(value) {
            store.setSortBy(value)
        }
    })

    const search = computed({
        get() {
            return store.search
        }, set(value) {
            store.setSearch(value)
        }
    })

    const totalItems = computed({
        get() {
            return store.totalItems
        }, set(value) {
            store.setTotalItems(value)
        }
    })

    const items = computed({
        get() {
            return store.items
        }, set(value) {
            store.setItems(value)
        }
    })

    const exportFiles = computed({
        get() {
            return store.exportFiles
        }, set(value) {
            store.setExportFiles(value)
        }
    })

    const importFiles = computed({
        get() {
            return store.importFiles
        }, set(value) {
            store.setImportFiles(value)
        }
    })

    const exportLoading = computed({
        get() {
            return store.exportLoading
        }, set(value) {
            store.setExportLoading(value)
        }
    })

    const importLoading = computed({
        get() {
            return store.importLoading
        }, set(value) {
            store.setImportLoading(value)
        }
    })

    const exportListVisible = computed({
        get() {
            return store.exportListVisible
        }, set(value) {
            store.setExportListVisible(value)
        }
    })

    const importListVisible = computed({
        get() {
            return store.importListVisible
        }, set(value) {
            store.setImportListVisible(value)
        }
    })

    const importError = computed({
        get() {
            return store.importError
        }, set(value) {
            store.setImportError(value)
        }
    })

    const filters = computed({
        get() {
            return store.filters
        }, set(value) {
            store.setFilters(value)
        }
    })

    const prepareDynamicFilters = computed(() => {
        return expandRangeFilters(store.dynamicFilters.map((filter: IEntityCrudFilter) => {
            return {
                field: filter.name,
                operator: filter.operator,
                value: filter.value
            }
        })) as IDraxFieldFilter[]
    })


    const getAllFilters = computed(() =>{
        return [
            ...expandRangeFilters(store.filters),
            ...prepareDynamicFilters.value
        ]  as IDraxFieldFilter[]
    })

    function resolveViewIndex(item: Record<string, any>, index?: number | null) {
        if (typeof index === 'number' && index >= 0) {
            return index
        }

        const itemIdentifier = entity.identifier ? item?.[entity.identifier] : getItemId(item)

        if (itemIdentifier !== undefined && itemIdentifier !== null) {
            return items.value.findIndex((currentItem: Record<string, any>) => {
                const currentIdentifier = entity.identifier ? currentItem?.[entity.identifier] : getItemId(currentItem)
                return currentIdentifier === itemIdentifier
            })
        }

        return items.value.findIndex((currentItem: Record<string, any>) => currentItem === item)
    }

    function openItemAt(operation: Exclude<IEntityCrudOperation, null>, item: Record<string, any>, index?: number) {
        const resolvedIndex = resolveViewIndex(item, index)
        currentViewIndex.value = resolvedIndex >= 0 ? resolvedIndex : null

        switch (operation) {
            case 'view':
                onView(item)
                return
            case 'edit':
                onEdit(item)
                return
            case 'delete':
                onDelete(item)
                return
        }
    }

    function onViewAt(item: Record<string, any>, index?: number) {
        openItemAt('view', item, index)
    }

    function onEditAt(item: Record<string, any>, index?: number) {
        openItemAt('edit', item, index)
    }

    function onDeleteAt(item: Record<string, any>, index?: number) {
        openItemAt('delete', item, index)
    }

    const canNavigatePrev = computed(() => {
        return canNavigateItems.value
            && currentViewIndex.value !== null
            && currentViewIndex.value > 0
    })

    const canNavigateNext = computed(() => {
        return canNavigateItems.value
            && currentViewIndex.value !== null
            && currentViewIndex.value < items.value.length - 1
    })

    function navigateView(direction: -1 | 1) {
        if (currentViewIndex.value === null || operation.value === null || !canNavigateItems.value) {
            return
        }

        const nextIndex = currentViewIndex.value + direction
        const nextItem = items.value[nextIndex]

        if (!nextItem) {
            return
        }

        currentViewIndex.value = nextIndex
        openItemAt(operation.value, nextItem, nextIndex)
    }


    async function doPaginate() {
        store.setLoading(true)
        store.setPaginationError("")
        try {

            const r: IDraxPaginateResult<any> = await entity?.provider.paginate({
                page: store.page,
                limit: store.itemsPerPage,
                orderBy: store.sortBy[0]?.key,
                order: store.sortBy[0]?.order,
                search: store.search,
                filters: getAllFilters.value
            })
            store.setItems(r.items)
            store.setTotalItems(r.total)
        } catch (e: any) {
            store.setItems([])
            store.setTotalItems(0)
            if(e && e.message){
                store.setPaginationError(e.message)

            }
            console.error("Error paginating", e)
        } finally {
            store.setLoading(false)
        }
    }

    async function doExport(format: 'JSON') {
        store.setExportLoading(true)
        store.setExportListVisible(true)
        try {

            if (!entity?.provider.export) {
                throw new Error("provider.export not implemented")
            }

            const headers: string = entity.exportHeaders.join(',')
            const headersTranslate: string | undefined = entity.exportHeadersTranslate?.map(t => $te(t) ? $t(t) : t).join(',')
            const fileName: string = entity.exportFileName

            const r: any = await entity?.provider.export({
                format: format,
                headers: headers,
                headersTranslate: headersTranslate,
                separator: ";",
                pretty: entity.exportPretty,
                fileName: fileName,
                orderBy: store.sortBy[0]?.key,
                order: store.sortBy[0]?.order,
                search: store.search,
                filters: getAllFilters.value
            })

            if (r && r.url) {
                store.addExportFile(r)
                store.showMessage("Export successful")
            }

            return r

        } catch (e) {
            store.setExportError(true)
            console.error("Error exporting csv", e)
        } finally {
            store.setExportLoading(false)
        }
    }

    async function doImport(file: File, format: 'CSV' | 'JSON') {
        store.setImportLoading(true)
        store.setImportListVisible(true)
        store.setImportError(false)
        try {
            if (!entity?.provider.import) {
                throw new Error("provider.import not implemented")
            }

            const result = await entity.provider.import(file, format)
            store.addImportFile(result)
            await doPaginate()
            store.showMessage(result?.message || "Import successful")
            return result
        } catch (e: any) {
            const response = e.error
            store.setImportError(true, response?.statusCode === 400 ? response.body?.message : '')
            store.setError(e.message || "An error occurred while importing")
            console.error("Error importing", e)
            return {status: 'error'}
        } finally {
            store.setImportLoading(false)
        }
    }


    function castFields(fields: IEntityCrud['fields'], item: any) {
        if (!item || typeof item !== 'object') {
            return item
        }

        fields.forEach(field => {
            switch (field.type) {
                case 'date':
                    item[field.name] = castDateValue(item[field.name])
                    break
                case 'ref':
                    item[field.name] = getItemId(item[field.name]) ? getItemId(item[field.name]) : item[field.name]
                    break
                case 'array.ref':
                    if (item[field.name] && Array.isArray(item[field.name])) {
                        item[field.name] = item[field.name].map(((i: any) => getItemId(i) ? getItemId(i) : i))
                    }
                    break
                case 'object':
                    castFields(field.objectFields ?? [], item[field.name])
                    break
                case 'array.object':
                    if (item[field.name] && Array.isArray(item[field.name])) {
                        item[field.name].forEach((arrayItem: any) => castFields(field.objectFields ?? [], arrayItem))
                    }
                    break
            }
        })

        return item
    }

    function cast(item: any) {
        return castFields(entity.fields, initializeFormDefaults(entity.fields, item))
    }

    function getFormJson(includeId = false): string {
        const item = {...form.value}
        if (!includeId) {
            delete item._id
        }
        return JSON.stringify(item, null, 2)
    }

    function getFormJsonTemplate(): string {
        return JSON.stringify(emptyRecord(entity.fields), null, 2)
    }

    function applyFormJson(json: string, onError?: (reason: FormJsonError) => void): boolean {
        let item: unknown
        try {
            item = JSON.parse(json)
        } catch {
            onError?.('syntax')
            return false
        }

        if (!item || typeof item !== 'object' || Array.isArray(item)) {
            onError?.(Array.isArray(item) ? 'arrayRoot' : 'objectRequired')
            return false
        }

        const values = cast({...entity.form, ...item})
        if (!Object.prototype.hasOwnProperty.call(item, '_id')) {
            delete values._id
        }
        store.setForm(values)
        store.resetErrors()
        return true
    }

    function onView(item: object) {
        store.setOperation("view")
        store.setForm(cast(cloneItem(item)))
        openDialog()
    }


    function onCreate() {
        store.setForm(entity.form)
        store.resetErrors()
        store.setOperation("create")
        openDialog()
    }

    function onEdit(item: object) {
        store.setForm(cast(cloneItem(item)))
        store.setOperation("edit")
        openDialog()
    }

    function prepareEdit(item: object) {
        store.setForm(cast(cloneItem(item)))
        store.setOperation("edit")
    }

    function cloneItem(item: object): object {
        try {
            return JSON.parse(JSON.stringify(item))
        } catch (error) {
            console.error("Error cloning item", error)
            return ({})
        }
    }

    function onDelete(item: object) {
        store.setForm(cast(cloneItem(item)))
        store.setOperation("delete")
        openDialog()
    }

    function onCancel() {
        closeDialog()
        store.setError("")
        store.setInputErrors(null)
    }

    async function onSubmit(formData: any): Promise<{ status: string, item?: any }> {
        store.setInputErrors(null)
        switch (store.operation) {
            case "view":
                closeDialog()
                return {status: 'viewed'}
            case "create":
                return doCreate(formData)
            case "edit":
                return doUpdate(formData)
            case "delete":
                return doDelete(formData)
        }
        return {status: 'unknown'}
    }

    function openDialog() {
        store.setDialog(true)
    }

    function closeDialog() {
        store.setDialog(false)
    }

    async function doCreate(formData: any) {
        try {
            store.setLoading(true)
            if (entity?.provider.create) {
                let item = await entity?.provider.create(toRaw(formData))
                await doPaginate()
                closeDialog()
                store.showMessage("Entity created successfully!")
                if(entity.redirectOnCreate){
                    router.push(entity.redirectOnCreate(item))
                }
                return {status: 'created', item: item}
            }
            throw new Error("provider.create not implemented")
        } catch (e: any) {
            if (e.inputErrors) {
                store.setInputErrors(e.inputErrors)
            }
            store.setError(e.message || "An error occurred while creating the entity")
            console.error("Error creating entity", e)
            return {status: 'error'}
        } finally {
            store.setLoading(false)
        }

    }

    async function doUpdate(formData: any) {
        try {
            store.setLoading(true)
            if (entity?.provider.update) {
                const identifier = formData[entity?.identifier] || getItemId(formData)
                let item = await entity?.provider.update(identifier, toRaw(formData))
                await doPaginate()
                closeDialog()
                store.showMessage("Entity updated successfully!")
                if(entity.redirectOnUpdate){
                    router.push(entity.redirectOnUpdate(item))
                }
                return {status: 'updated', item: item}
            }
            throw new Error("provider.update not implemented")

        } catch (e: any) {
            //console.log("inputErrors", e.inputErrors)
            if (e.inputErrors) {
                store.setInputErrors(e.inputErrors)
            }
            store.setError(e.message || "An error occurred while updating the entity")
            console.error("Error updating entity", e)
            return {status: 'error'}
        } finally {
            store.setLoading(false)
        }

    }

    async function doDelete(formData: any) {
        try {
            store.setLoading(true)
            if (entity?.provider.delete) {
                const identifier = formData[entity?.identifier] || getItemId(formData)
                await entity?.provider.delete(identifier)
                await doPaginate()
                closeDialog()
                store.showMessage("Entity deleted successfully!")
                if(entity.redirectOnDelete){
                    router.push(entity.redirectOnDelete(formData))
                }
                return {status: 'deleted'}
            }
            throw new Error("provider.delete not implemented")
        } catch (e: any) {
            store.setError(e.message || "An error occurred while deleting the entity")
            console.error("Error updating entity", e)
            return {status: 'error'}
        } finally {
            store.setLoading(false)
        }

    }

    function resetCrudStore() {
        store.$reset()
    }

    function prepareFilters() {

        const staticFilters : IDraxFieldFilter[] = entity.filters.map(
            (filter: IEntityCrudFilter) =>
                ({
                    field: filter.name,
                    value: createCrudFilterValue(filter),
                    operator: (filter.operator ? filter.operator : 'eq')
                })
        ) as IDraxFieldFilter[]

        store.setFilters(staticFilters)
    }

    function prepareSort(){
        if(entity.sortBy){
            store.setSortBy([{key: entity.sortBy, order: entity.sortOrder}])
        }
    }

    async function clearFilters() {
        prepareFilters()
        store.setSearch("")
        search.value = ""
        await nextTick(async () => {
            await doPaginate()
        })

    }

    async function applyFilters() {
        await doPaginate()
    }

    watch(dialog, (value) => {
        if (!value) {
            currentViewIndex.value = null
        }
    })


    return {
        doPaginate, doExport, doImport, doUpdate, doCreate, doDelete,
        onView, onCreate, onEdit, onDelete, onCancel, onSubmit, resetCrudStore,
        onViewAt, onEditAt, onDeleteAt, navigateView, resolveViewIndex, openItemAt,
        dialog,  notify, error, paginationError, message, formValid,
        form, getForm, setForm, getFormJson, getFormJsonTemplate, applyFormJson,
        operation, getOperation, setOperation,
        currentViewIndex, canNavigateItems, canNavigatePrev, canNavigateNext,
        loading, itemsPerPage, page, sortBy, search, totalItems, items,
        prepareFilters, filters, clearFilters, applyFilters, prepareSort,
        exportFiles, importFiles, exportLoading, importLoading, exportListVisible, importListVisible, exportError, importError,
        importErrorDetail: computed(() => store.importErrorDetail),
        cloneItem, cast, prepareEdit,
        isDynamicFiltersEnable
    }

}
