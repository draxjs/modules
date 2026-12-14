interface ITenantBase{
    _id?: string
    id?: string
    name: string,
    active?: boolean
    custom?: Record<string, any>
    createdAt?: string
    updatedAt?: string
}

interface ITenant{
    _id: string
    id?: string
    name: string
    active: boolean
    custom?: Record<string, any>
    createdAt?: string
    updatedAt?: string
}


export {ITenant, ITenantBase}
