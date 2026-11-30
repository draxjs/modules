import type {IEntityCrudHeader} from "./IEntityCrudHeader";
import type {IEntityCrudPermissions} from "./IEntityCrudPermissions";
import type {IEntityCrudField} from "./IEntityCrudField";
import type {IEntityCrudFilter} from "./IEntityCrudFilter";
import type {IEntityCrudForm} from "./IEntityCrudForm";
import type {IEntityCrudRules} from "./IEntityCrudRules";
import type {IEntityCrudOnInput} from "./IEntityCrudOnInput";
import type {IEntityCrudRefs} from "./IEntityCrudRefs";
import type {IDraxCrudProvider} from "./IDraxCrudProvider";
import type {IDraxFieldFilter} from "./IDraxFieldFilter";
import type {IEntityCrudFieldVariant} from "./IEntityCrudFieldVariant";
import type {IEntityCrudOperation} from "./IEntityCrudOperation";


interface IEntityCrud {
  name: string
  i18nName: string
  identifier: string
  displayField?: string
  headers: IEntityCrudHeader[]
  selectedHeaders: string[]  // Nuevo getter
  actionHeaders: IEntityCrudHeader[]
  permissions: IEntityCrudPermissions
  fields: IEntityCrudField[]
  createFields: IEntityCrudField[]
  updateFields: IEntityCrudField[]
  deleteFields: IEntityCrudField[]
  viewFields: IEntityCrudField[]
  filters: IEntityCrudFilter[]
  sortBy?: string | undefined
  sortOrder: 'desc' | 'asc'
  form: IEntityCrudForm
  formFilters: IDraxFieldFilter[]
  isViewable: boolean
  isEditable: boolean
  isItemEditable: (item?: any) => boolean
  isItemDeletable: (item?: any) => boolean
  isCreatable: boolean
  isDeletable: boolean
  isExportable: boolean
  isImportable: boolean
  isRecordJsonEnabled?: boolean
  isFilterable: boolean
  isColumnSelectable: boolean
  isRefreshable: boolean
  isSavedQueriesEnabled: boolean
  isGroupable: boolean
  isAiAssistable: boolean
  isRouteFormEnable: boolean
  navigationOperations: IEntityCrudOperation[]
  dialogFullscreen: boolean
  dialogMaxWidth?: string
  dialogZindex?: number
  exportFormats: string[]
  importFormats: string[]
  exportHeaders: string[]
  exportHeadersTranslate?: string[]
  exportFileName: string
  exportPretty: boolean

  containerFluid?: boolean

  cardClass?: string
  cardDensity?: 'default' | 'comfortable' | 'compact' | undefined

  toolbarClass?: string
  toolbarDensity?: 'default' | 'comfortable' | 'compact' | undefined

  tableDensity?: 'default' | 'comfortable' | 'compact' | undefined
  tableStriped?: null | 'odd' | 'even'

  headerProps?: Record<string, any>;

  footerClass?: string

  listMode?: 'table' | 'gallery' | 'responsive' | string

  searchEnable?: boolean
  filtersEnable?: boolean
  dynamicFiltersEnable?: boolean

  filterButtons?: boolean
  cleanFilterClass?: string
  applyFilterClass?: string

  cancelBtnFormClass?: string
  submitBtnFormClass?: string
  formActionsFixed?: boolean

  tabs?: string[]
  menus?: string[]
  sections?: string[]
  menuMaxHeight?: string

  refs: IEntityCrudRefs
  getRef(ref: string | undefined): IEntityCrud

  rules: IEntityCrudRules
  getRule(field: string | undefined): Array<Function> | undefined

  onInputs: IEntityCrudOnInput
  getOnInput(field: string | undefined): Function | undefined

  provider: IDraxCrudProvider<any, any, any>

  inputVariantCreate?: IEntityCrudFieldVariant
  inputVariantEdit?: IEntityCrudFieldVariant
  inputVariantView?: IEntityCrudFieldVariant
  inputVariantDelete?: IEntityCrudFieldVariant

  redirectOnCreate?: (item?: any) => string
  redirectOnUpdate?: (item?: any) => string
  redirectOnDelete?: (item?: any) => string
}


export type {IEntityCrud}
