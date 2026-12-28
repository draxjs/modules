import {defineStore} from "pinia";
import type {IEntityCrudOperation, IDraxFieldFilter, IEntityCrudFilter} from "@drax/crud-share";

export const useCrudStore = (id: string = 'entity') => defineStore('CrudStore'+id, {
    state: () => (
        {
            operation: null as IEntityCrudOperation,
            currentViewIndex: null as number | null,
            dialog: false as boolean,
            form: {} as any,
            formValid: {} as any,
            notify: false as boolean,
            message: '' as string,
            error: '' as string,
            paginationError: '' as string,
            filters: [] as IDraxFieldFilter[],
            dynamicFilters: [{
                default: undefined,
                label: "",
                name: "",
                operator: "eq",
                type: "string",
                permission: "",
                value: ""
            }] as IEntityCrudFilter[],
            dynamicFiltersEnable: false as boolean,
            items: [] as any[],
            totalItems: 0 as number,
            itemsPerPage: 10 as number,
            page: 1 as number,
            search: '' as string,
            sortBy: [] as any[],
            loading: false,
            inputErrors: null,
            exportLoading: false,
            importLoading: false,
            exportFiles: [] as string[],
            importFiles: [] as any[],
            exportListVisible: false,
            importListVisible: false,
            exportError: false,
            importError: false,
            importErrorDetail: '',
            visibleColumns: []
        }
    ),
    getters: {
        getFieldValue(state: any) {
            return (fieldName: string) => {
                if (fieldName && state.form[fieldName]) {
                    return state.form[fieldName]
                }
                return undefined
            }
        },
        getFieldInputErrors(state: any) {
            return (fieldName: string) => {
                if (state.inputErrors && state.inputErrors[fieldName]) {
                    return state.inputErrors[fieldName]
                }
                return []
            }
        },
        hasFieldListInputErrors(state: any) {
            return (fieldListName: string) => {
                if(state.inputErrors && typeof state.inputErrors === 'object'){
                    for(const key in state.inputErrors) {
                        if (key === fieldListName || key.startsWith(`${fieldListName}.`)) {
                            return true
                        }
                    }
                }
                return false
            }
        },
        getFilterIndex(state: any) {
            return (filterName: string) => {
                return state.filters.findIndex((filter: any) => filter.field === filterName)
            }
        }

    },
    actions: {
        setOperation(operation: IEntityCrudOperation) {
            this.operation = operation
        },
        setCurrentViewIndex(index: number | null) {
            this.currentViewIndex = index
        },
        setDialog(dialog: boolean) {
            this.dialog = dialog
        },
        setForm(form: any) {
            this.form = form
        },
        setFormFieldValue(name: string, value: any) {
            this.form[name] = value
        },
        setFormValid(formValid: any) {
            this.formValid = formValid
        },
        setError(error: string) {
            this.error = error
        },
        showMessage(message: string) {
            this.message = message
            this.notify = true
        },
        setNotify(notify: boolean) {
            this.notify = notify
        },
        setMessage(message: string) {
            this.message = message
        },
        setItems(items: any[]) {
            this.items = items
        },
        setTotalItems(totalItems: number) {
            this.totalItems = totalItems
        },
        setItemsPerPage(itemsPerPage: number) {
            this.itemsPerPage = itemsPerPage
        },
        setPage(page: number) {
            this.page = page
        },
        setSearch(search: string) {
            this.search = search
        },
        setSortBy(sortBy: any[]) {
            this.sortBy = sortBy
        },
        setLoading(loading: boolean) {
            this.loading = loading
        },
        setInputErrors(inputErrors: any) {
            this.inputErrors = inputErrors
        },
        removeArrayItemInputErrors(fieldName: string, removedIndex: number) {
            if (!this.inputErrors || typeof this.inputErrors !== 'object') {
                return
            }

            const nextInputErrors: Record<string, any> = {}
            const fieldNamePattern = fieldName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
            const fieldIndexPattern = new RegExp(`^${fieldNamePattern}\\.(\\d+)(\\..+)?$`)

            for (const key in this.inputErrors) {
                if (key === fieldName) {
                    continue
                }

                const match = key.match(fieldIndexPattern)

                if (!match) {
                    nextInputErrors[key] = this.inputErrors[key]
                    continue
                }

                const currentIndex = Number(match[1])

                if (currentIndex === removedIndex) {
                    continue
                }

                const nextIndex = currentIndex > removedIndex ? currentIndex - 1 : currentIndex
                nextInputErrors[`${fieldName}.${nextIndex}${match[2] || ''}`] = this.inputErrors[key]
            }

            this.inputErrors = Object.keys(nextInputErrors).length > 0 ? nextInputErrors : null
        },
        reorderArrayItemInputErrors(fieldName: string, fromIndex: number, toIndex: number) {
            if (!this.inputErrors || typeof this.inputErrors !== 'object' || fromIndex === toIndex) {
                return
            }

            const nextInputErrors: Record<string, any> = {}
            const fieldNamePattern = fieldName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
            const fieldIndexPattern = new RegExp(`^${fieldNamePattern}\\.(\\d+)(\\..+)?$`)

            for (const key in this.inputErrors) {
                if (key === fieldName) {
                    continue
                }

                const match = key.match(fieldIndexPattern)

                if (!match) {
                    nextInputErrors[key] = this.inputErrors[key]
                    continue
                }

                const currentIndex = Number(match[1])
                let nextIndex = currentIndex

                if (currentIndex === fromIndex) {
                    nextIndex = toIndex
                } else if (fromIndex < toIndex && currentIndex > fromIndex && currentIndex <= toIndex) {
                    nextIndex = currentIndex - 1
                } else if (fromIndex > toIndex && currentIndex >= toIndex && currentIndex < fromIndex) {
                    nextIndex = currentIndex + 1
                }

                nextInputErrors[`${fieldName}.${nextIndex}${match[2] || ''}`] = this.inputErrors[key]
            }

            this.inputErrors = Object.keys(nextInputErrors).length > 0 ? nextInputErrors : null
        },
        clearFieldInputErrors(fieldName: string) {
            if (!this.inputErrors || typeof this.inputErrors !== 'object') {
                return
            }

            const nextInputErrors = {...this.inputErrors}
            delete nextInputErrors[fieldName]
            this.inputErrors = Object.keys(nextInputErrors).length > 0 ? nextInputErrors : null
        },
        resetErrors() {
            this.inputErrors = null
            this.error = ''
        },
        setExportFiles(exportFiles: string[]) {
            this.exportFiles = exportFiles
        },
        addExportFile(exportFile: string) {
            this.exportFiles.push(exportFile)
        },
        setImportFiles(importFiles: any[]) {
            this.importFiles = importFiles
        },
        addImportFile(importFile: any) {
            this.importFiles.push(importFile)
        },
        setExportLoading(exportLoading: boolean) {
            this.exportLoading = exportLoading
        },
        setImportLoading(importLoading: boolean) {
            this.importLoading = importLoading
        },
        setExportListVisible(exportListVisible: boolean) {
            this.exportListVisible = exportListVisible
        },
        setImportListVisible(importListVisible: boolean) {
            this.importListVisible = importListVisible
        },
        setExportError(error: boolean){
            this.exportError = error
        },
        setImportError(error: boolean, detail = ''){
            this.importError = error
            this.importErrorDetail = detail
        },
        setFilters(filters: IDraxFieldFilter[]) {
            this.filters = filters
        },
        setFilterValue(name:string, value:any) {
            const index = this.getFilterIndex(name)
            if (index >= 0) {
                this.filters[index].value = value
            }
        },
        addDynamicFilter(filter: IDraxFieldFilter) {
            this.dynamicFilters.push(filter)
        },
        removeDynamicFilter(index: number) {
            this.dynamicFilters.splice(index, 1)
        },
        setDynamicFilters(filters: IDraxFieldFilter[]) {
            this.dynamicFilters = filters
        },
        setDynamicFilterValue(name:string, value:any) {
            const index = this.getFilterIndex(name)
            if (index >= 0) {
                this.dynamicFilters[index].value = value
            }
        },
        setDynamicFiltersEnable(enable: boolean) {
            this.dynamicFiltersEnable = enable
        },
        setVisibleColumns(columns: string[]) {
            this.visibleColumns = columns
        },

        clearVisibleColumns() {
            this.visibleColumns = []
        },
        setPaginationError(val: string){
            this.paginationError = val
        }
    }

})()
