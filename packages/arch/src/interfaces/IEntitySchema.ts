type IType = 'string' | 'longString' | 'number' | 'boolean' | 'date' | 'object' | 'record' | 'ref' | 'refvalue' | 'enum' | 'password' | 'file' | 'fullFile' |'array.string' | 'array.number' | 'array.object' | 'array.record' | 'array.ref' | 'array.refvalue' | 'array.enum' | 'array.fullFile'

interface IFieldSchema{
    type: IType
    required?: boolean
    index?: boolean
    search?: boolean
    unique?: boolean
    default?: any
    enum?: string[]
    ref?: string
    refDisplay?: string
    refValue?: string
    schema?: ISchema
    header?: boolean
    smCol?: number
    mdCol?: number
    lgCol?: number
    xlCol?: number
    groupTab?: string
    groupMenu?: string
    hint?: string
    persistentHint?: boolean
    placeholder?: string
    persistentPlaceholder?: boolean
    prependIcon?: string
    prependInnerIcon?: string
    appendIcon?: string
    appendInnerIcon?: string
    permission?: string
    readonly?: boolean
    hideDetails?: boolean
}

interface ISchema{
    [key: string]: IFieldSchema
}


interface IEntitySchema{
    name: string
    module: string
    identifier?: string
    apiBasePath?: string
    collectionName?: string
    apiTag?: string
    /** Campo del schema que guarda el tenant. Default: 'tenant' */
    tenantField?: string
    /** Campo del schema que guarda el usuario dueño. Default: 'user' o 'createdBy' */
    userField?: string
    schema: ISchema
    tabs?: string[]
    menus?: string[]
}

export type {IEntitySchema, ISchema, IFieldSchema, IType}
