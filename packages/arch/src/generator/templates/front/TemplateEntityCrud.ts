import {IEntitySchema, IFieldSchema, ISchema} from "../../../interfaces/IEntitySchema";

const collectRefs = (schema: ISchema, refs = new Set<string>()): Set<string> => {
    for (const field in schema) {
        const fieldSchema = schema[field]
        if (['ref', 'array.ref', 'refvalue', 'array.refvalue'].includes(fieldSchema.type) && fieldSchema.ref) {
            refs.add(fieldSchema.ref)
        }
        if (['object', 'array.object'].includes(fieldSchema.type) && fieldSchema.schema) {
            collectRefs(fieldSchema.schema, refs)
        }
    }
    return refs;
}

const generateRefs = (schema: ISchema) => {
    return [...collectRefs(schema)]
        .map(ref => `${ref}: ${ref}Crud.instance `)
        .join(",\n");
}

const generateImportRefs = (entity: IEntitySchema) => {
    return [...collectRefs(entity.schema)]
        .filter(ref => ref !== entity.name) // una entidad que se referencia a si misma no se importa
        .map(ref => ['Tenant', 'User', 'Role'].includes(ref)
            ? `import {${ref}Crud} from "@drax/identity-vue"`
            : `import ${ref}Crud from "./${ref}Crud";`)
        .join("\n");
}

const generateRules = (schema: ISchema) => {
    let content: string = ""
    let fields: Array<string> = []


    for (const field in schema) {
        if (schema[field].required && ['number', 'boolean'].includes(schema[field].type)) {
            // 0 y false son valores validos
            fields.push(`${field}: [(v: any) => (v !== null && v !== undefined && v !== '') || 'validation.required']`)
        } else if (schema[field].required) {
            fields.push(`${field}: [(v: any) => !!v || 'validation.required']`)
        } else if(['object','array.object'].includes(schema[field].type)) {
            fields.push(`${field}: []`)
        }
        //TODO add object rules support
        // if(schema[field].type === 'object' && schema[field].schema){
        //     for (const sfield in schema[field].schema) {
        //         fields.push(`${field}_${sfield}: []`)
        //     }
        // }
    }
    content += fields.join(",\n")
    return content;
}

const generateHeaders = (schema: ISchema) => {
    let content: string = ""
    let fields: Array<string> = []


    for (const field in schema) {
        if (schema[field].header) {
            fields.push(`{title: '${field}',key:'${field}', align: 'start'}`)
        }
    }
    content += fields.join(",\n")
    return content;
}

// Devuelve el codigo fuente del valor por defecto
const generateDefault = (fieldSchema: IFieldSchema): any => {
        switch (fieldSchema.type) {
            case "string":
            case "refvalue":
            case "longString":
            case "password":
            case "file":
                return fieldSchema.default != undefined ? `'${fieldSchema.default}'` : `''`
            case "fullFile":
                return `{}`
            case "number":
                return fieldSchema.default != undefined ? fieldSchema.default : null
            case "boolean":
                return fieldSchema.default != undefined ? fieldSchema.default : false
            case "ref":
            case "date":
            case "enum":
                return fieldSchema.default != undefined ? `'${fieldSchema.default}'` : null
            case "array.string":
            case "array.refvalue":
            case "array.number":
            case "array.ref":
            case "array.object":
            case "array.enum":
                return Array.isArray(fieldSchema.default) ? `${JSON.stringify(fieldSchema.default)}` : `[]`
            case "object":
                return generateObjectDefault(fieldSchema.schema)
            default:
                    return null
        }
}

const generateObjectDefault = (schema: ISchema = {}) => {
    const properties = Object.keys(schema)
        .map(field => `${JSON.stringify(field)}:${generateDefault(schema[field])}`)
    return `{${properties.join(',')}}`
}

const generateFields = (schema: ISchema | undefined) => {
    let content: string = ""
    let fields: Array<string> = []

    if (schema === undefined) {
        throw new Error("generateFields: schema is undefined")
    }

    for (const field in schema) {

        const compositionField = [
            `name:'${field}'`,
            `type:'${schema[field].type}'`,
            `label:'${field}'`,
            `default:${generateDefault(schema[field])}`,
        ]

        for (const size of ['sm', 'md', 'lg', 'xl'] as const) {
            const columns = schema[field][`${size}Col`]
            if (columns !== undefined) {
                compositionField.push(`${size}: ${columns}`)
            }
        }

        if(schema[field].groupMenu){
            compositionField.push(`groupMenu: '${schema[field].groupMenu}'`)
        }

        if(schema[field].groupTab){
            compositionField.push(`groupTab: '${schema[field].groupTab}'`)
        }

        if(schema[field].hint){
            compositionField.push(`hint: '${schema[field].hint}'`)
        }


        if (schema[field].persistentHint !== undefined) {
            compositionField.push(`persistentHint: ${schema[field].persistentHint}`)
        }

        if (schema[field].placeholder) {
            compositionField.push(`placeholder: '${schema[field].placeholder}'`)
        }

        if (schema[field].persistentPlaceholder !== undefined) {
            compositionField.push(`persistentPlaceholder: ${schema[field].persistentPlaceholder}`)
        }

        if (schema[field].prependIcon) {
            compositionField.push(`prependIcon: '${schema[field].prependIcon}'`)
        }

        if (schema[field].prependInnerIcon) {
            compositionField.push(`prependInnerIcon: '${schema[field].prependInnerIcon}'`)
        }

        if (schema[field].appendIcon) {
            compositionField.push(`appendIcon: '${schema[field].appendIcon}'`)
        }

        if (schema[field].appendInnerIcon) {
            compositionField.push(`appendInnerIcon: '${schema[field].appendInnerIcon}'`)
        }

        if (schema[field].permission) {
            compositionField.push(`permission: '${schema[field].permission}'`)
        }

        if (schema[field].readonly !== undefined) {
            compositionField.push(`readonly: ${schema[field].readonly}`)
        }

        if (schema[field].hideDetails !== undefined) {
            compositionField.push(`hideDetails: ${schema[field].hideDetails}`)
        }

        switch (schema[field].type) {
            case "ref":
            case "array.ref":
            case "refvalue":
            case "array.refvalue":
                compositionField.push(`ref: '${schema[field].ref}'`)
                compositionField.push(`refDisplay: '${schema[field].refDisplay ?? 'name'}'`)
                if (['refvalue', 'array.refvalue'].includes(schema[field].type)) {
                    compositionField.push(`refValue: '${schema[field].refValue ?? 'name'}'`)
                }
                break;
            case "enum":
            case "array.enum":
                compositionField.push(`enum: ['${schema[field].enum?.join("', '")}']`)
                break;
            case "object":
            case "array.object":
                if (!schema[field].schema) {
                    throw new Error("object fields must have a schema")
                }
                compositionField.push(`objectFields: [${generateFields(schema[field].schema)}]`)
                break;

        }

        fields.push(`{${compositionField.join(',')}}`)

    }
    content += fields.join(",\n")
    return content;
}

const generateTabs = (entity: IEntitySchema) => {
    if(!entity?.tabs) return ""
    return entity?.tabs?.map(tab => `'${tab}'`).join(", ")
}

const generateMenus = (entity: IEntitySchema) => {
    if(!entity?.menus) return ""
    return entity?.menus?.map(menu => `'${menu}'`).join(", ")
}



export const TemplateEntityCrud = (entity: IEntitySchema) => `
import {EntityCrud, useCrudStore} from "@drax/crud-vue";
import type {
  IDraxCrudProvider,
  IDraxFieldFilter,
  IEntityCrud,
  IEntityCrudField,
  IEntityCrudFieldVariant,
  IEntityCrudFilter,
  IEntityCrudForm,
  IEntityCrudHeader,
  IEntityCrudOnInput,
  IEntityCrudOperation,
  IEntityCrudPermissions,
  IEntityCrudRefs,
  IEntityCrudRules
} from "@drax/crud-share";
import ${entity.name}Provider from "../providers/${entity.name}Provider";

//Import EntityCrud Refs
${generateImportRefs(entity)}

class ${entity.name}Crud extends EntityCrud implements IEntityCrud {

  static singleton: ${entity.name}Crud
  private store

  constructor() {
    super();
    this.name = '${entity.name}'
    this.store = useCrudStore(this.name)
  }
  
  static get instance(): ${entity.name}Crud {
    if(!${entity.name}Crud.singleton){
      ${entity.name}Crud.singleton = new ${entity.name}Crud()
    }
    return ${entity.name}Crud.singleton
  }

  get identifier(): string {
    return '_id'
  }

  get i18nName(): string {
    return super.i18nName
  }

  get permissions(): IEntityCrudPermissions {
    return {
      manage: '${entity.name.toLowerCase()}:manage', 
      view: '${entity.name.toLowerCase()}:view', 
      create: '${entity.name.toLowerCase()}:create', 
      update: '${entity.name.toLowerCase()}:update', 
      delete: '${entity.name.toLowerCase()}:delete'
    }
  }

  get headers(): IEntityCrudHeader[] {
    return [
        ${generateHeaders(entity.schema)}
    ]
  }
  
  get selectedHeaders(): string[] {
    return this.headers.map(header => header.key)
  }
  
  get actionHeaders(): IEntityCrudHeader[] {
    return [
      {
        title: 'action.actions',
        key: 'actions',
        sortable: false,
        align: 'center',
        minWidth: '190px',
        fixed: 'end'
      },
    ]
  }

  get provider(): IDraxCrudProvider<any, any, any> {
    return ${entity.name}Provider.instance
  }
  
  get refs(): IEntityCrudRefs {
    return {
      ${generateRefs(entity.schema)}
    }
  }

  get rules(): IEntityCrudRules {
    return {
      ${generateRules(entity.schema)}
    }
  }

  get onInputs(): IEntityCrudOnInput {
    return {}
  }

  get fields(): IEntityCrudField[] {
    return [
        ${generateFields(entity.schema)}
    ]
  }
  
  get createFields(): IEntityCrudField[] {
    return super.createFields
  }

  get updateFields(): IEntityCrudField[] {
    return super.updateFields
  }

  get viewFields(): IEntityCrudField[] {
    return super.viewFields
  }

  get deleteFields(): IEntityCrudField[] {
    return super.deleteFields
  }

  get form(): IEntityCrudForm {
    return super.form
  }

  get filters(): IEntityCrudFilter[] {
    return [
      //{name: '_id', type: 'string', label: 'ID', default: '', operator: 'eq' },
    ]
  }
  
  get formFilters(): IDraxFieldFilter[] {
    return super.formFilters
  }

  get sortBy(): string | undefined {
    return undefined
  }

  get sortOrder(): 'desc' | 'asc' {
    return 'asc'
  }

  get isViewable() {
    return true
  }

  get isEditable() {
    return true
  }

  get isCreatable() {
    return true
  }

  get isDeletable() {
    return true
  }

  get isExportable() {
    return true
  }

  get exportFormats() {
    return ['CSV', 'JSON']
  }

  get exportHeaders() {
    return ['_id', ...this.fields.filter(field => field.type !== 'password').map(field => field.name)]
  }

  get exportFileName() {
    return 'export'
  }

  get exportPretty() {
    return true
  }

  get isImportable() {
    return false
  }
  
  get isRecordJsonEnabled(): boolean {
    return true
  }

  get isColumnSelectable() {
    return true
  }

  get isRefreshable() {
    return true
  }

  get isGroupable() {
    return true
  }

  get importFormats() {
    return ['CSV', 'JSON']
  }

  get dialogFullscreen() {
    return false
  }
  
  get dialogMaxWidth() {
    return ''
  }

  get dialogZindex() {
    return 1999
  }

  get tabs(): string[] {
    return [
     ${generateTabs(entity)}
    ]
  }
  
  get menus(): string[] {
    return [
     ${generateMenus(entity)}
    ]
  }
  
  get sections(): string[] {
    return []
  }

  get menuMaxHeight() {
    return '300px'
  }

  get searchEnable() {
    return true
  }

  get isFilterable() {
    return true
  }

  get filtersEnable() {
    return true
  }

  get dynamicFiltersEnable() {
    return true
  }

  get filterButtons() {
    return true
  }

  get applyFilterClass() {
    return 'bg-primary'
  }

  get cleanFilterClass() {
    return 'text-grey'
  }

  get containerFluid() {
    return true
  }

  get cardDensity(): 'default' | 'comfortable' | 'compact' | undefined {
    return undefined
  }

  get cardClass(): string {
    return ''
  }

  get toolbarDensity(): 'default' | 'comfortable' | 'compact' | undefined {
    return undefined
  }

  get toolbarClass(): string {
    return 'bg-primary'
  }

  get tableDensity(): 'default' | 'comfortable' | 'compact' | undefined {
    return undefined
  }

  get headerProps() {
    return {class: 'bg-primary'}
  }

  get tableStriped(): null | 'odd' | 'even' {
    return 'even'
  }

  get footerClass() {
    return 'bg-primary'
  }

  get isAiAssistable() {
    return false
  }

  get isRouteFormEnable(): boolean {
    return false
  }

  get navigationOperations(): IEntityCrudOperation[] {
    return ['view'] // edit, delete
  }

  get isSavedQueriesEnabled() {
    return true
  }

  get submitBtnFormClass() {
    return 'bg-primary'
  }

  get cancelBtnFormClass() {
    return 'text-grey'
  }

  get formActionsFixed(): boolean {
    return true
  }

  get inputVariantCreate(): IEntityCrudFieldVariant {
    return 'outlined'
  }

  get inputVariantEdit(): IEntityCrudFieldVariant {
    return 'outlined'
  }

  get inputVariantView(): IEntityCrudFieldVariant {
    return 'solo-filled'
  }

  get inputVariantDelete(): IEntityCrudFieldVariant {
    return 'solo-filled'
  }

}

export default ${entity.name}Crud

`
