import {IEntitySchema, ISchema} from "../../../interfaces/IEntitySchema";

const generateT = (schema: ISchema) => {
    let content: string = ""
    let fields: Array<string> = []
    const keys = new Set<string>()

    const addKey = (key: string) => {
        if (!keys.has(key)) {
            keys.add(key)
            fields.push(`           ${key}:'${key}'`)
        }
    }

    for (const field in schema) {
        addKey(field)
        if(schema[field].type === "object" || schema[field].type === "array.object"){
            for (const sfield in schema[field].schema) {
                addKey(sfield)
            }
        }
    }
    content += fields.join(",\n")
    return content;
}

const generateTabs = (entity: IEntitySchema) => {
    let content: string = ""
    let tabs: Array<string> = []
    const keys = new Set<string>()

    const addKey = (key?: string) => {
        if (key && !keys.has(key)) {
            keys.add(key)
            tabs.push(`           ${key}:'${key}'`)
        }
    }

    entity.tabs?.forEach(addKey)
    entity.menus?.forEach(addKey)

    for (const field in entity.schema) {
        addKey(entity.schema[field].groupTab)
        addKey(entity.schema[field].groupMenu)
    }

    content += tabs.join(",\n")
    return content;
}

const capitalizeFirstLetter = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);


export const Templatei18n = (entity: IEntitySchema) => `
const messages = {
  en: {
  
    ${entity.name.toLowerCase()}: {
          entity: '${entity.name}',
          menu: '${entity.name}',
          crud: '${capitalizeFirstLetter(entity.name)}',
          field:{
            ${generateT(entity.schema)}
          },
          tabs: {
            ${generateTabs(entity)}
          }
      },
      permission: {
              '${entity.name.toLowerCase()}:view': 'View ${entity.name}',
              '${entity.name.toLowerCase()}:create': 'Create ${entity.name}',
              '${entity.name.toLowerCase()}:update': 'Edit ${entity.name}',
              '${entity.name.toLowerCase()}:delete': 'Delete ${entity.name}',
              '${entity.name.toLowerCase()}:manage': 'Manage ${entity.name}',
      }
  },
  es: {
     ${entity.name.toLowerCase()}: {
          entity: '${entity.name}',
          menu: '${entity.name}',
          crud: '${capitalizeFirstLetter(entity.name)}',
          field:{
            ${generateT(entity.schema)}
          },
          tabs: {
            ${generateTabs(entity)}
          }
      },
     permission: {
              '${entity.name.toLowerCase()}:view': 'Ver ${entity.name}',
              '${entity.name.toLowerCase()}:create': 'Crear ${entity.name}',
              '${entity.name.toLowerCase()}:update': 'Editar ${entity.name}',
              '${entity.name.toLowerCase()}:delete': 'Eliminar ${entity.name}',
              '${entity.name.toLowerCase()}:manage': 'Gestionar ${entity.name}',
     }
  }
}

export default messages;  
`
