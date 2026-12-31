import {IEntitySchema, ISchema} from "../../../interfaces/IEntitySchema";

const generateEntityBaseSchema = (schema: ISchema) => {
    let content: string = ""
    let fields: Array<string> = []


    for(const field in schema){

        if(field === "createdBy"){
            fields.push(`    ${field}: z.coerce.string().optional()`)
            continue;
        }


        switch (schema[field].type) {
            case "string":
            case "refvalue":
            case "password":
            case "file":
            case "longString":
                fields.push(`    ${field}: z.string()${schema[field].required? ".min(1,'validation.required')" : ".optional()"}${schema[field].default? ".default('"+schema[field].default+"')" : ""}`)
                break;
            case "enum":
                if(!schema[field].enum){
                    throw new Error("enum fields must have a enum")
                }
                fields.push(`    ${field}: z.enum(['${schema[field].enum.join("', '")}'])${schema[field].required? "" : ".optional()"}${schema[field].default? ".default('"+schema[field].default+"')" : ""}`)
                break;
            case "number":
                fields.push(`    ${field}: z.number()${schema[field].required? ".min(0,'validation.required')" : ".nullable().optional()"}${schema[field].default? ".default("+schema[field].default+")" : ""}`)
                break;
            case "boolean":
                fields.push(`    ${field}: z.boolean()${schema[field].required? "" : ".optional()"}`)
                break;
            case "date":
                fields.push(`    ${field}: ${schema[field].required ? 'z.coerce.date({error: "validation.date"})' : 'z.coerce.date().nullable().optional()'}`)
                break;
            case "ref":
                fields.push(`    ${field}: z.coerce.string()${schema[field].required ? ".min(1,'validation.required')" : ".optional().nullable()"}`)
                break;
            case "record":
                fields.push(`    ${field}: z.record(z.string(),z.unknown())${schema[field].required ? "" : ".optional().nullable()"}`)
                break;
            case "fullFile":
                fields.push(`    ${field}: z.object({
                filename: z.string().optional(),
                filepath: z.string().optional(),
                size: z.number().optional(),
                mimetype: z.string().optional(),
                url: z.string().optional()
                })${schema[field].required ? "" : ".optional().nullable().default(null)"}`)
                break;
            case "object":
                if(!schema[field].schema){
                    throw new Error("object fields must have a schema")
                }
                fields.push(`    ${field}: z.object({${generateEntityBaseSchema(schema[field].schema)}})${schema[field].required ? "" : ".optional().nullable()"}`)
                break;
            case "array.string":
            case "array.refvalue":
                fields.push(`    ${field}: z.array(z.string())${schema[field].required ? "" : ".optional()"}${schema[field].default? ".default("+JSON.stringify(schema[field].default)+")" : ""}`)
                break;
            case "array.enum":
                if(!schema[field].enum){
                    throw new Error("enum fields must have a enum")
                }
                fields.push(`    ${field}: z.array(z.enum(['${schema[field].enum.join("', '")}']))${schema[field].required ? "" : ".optional()"}${schema[field].default? ".default("+JSON.stringify(schema[field].default)+")" : ""}`)
                break;
            case "array.number":
                fields.push(`    ${field}: z.array(z.number())${schema[field].required ? "" : ".optional()"}${schema[field].default? ".default("+JSON.stringify(schema[field].default)+")" : ""}`)
                break;
            case "array.record":
                fields.push(`    ${field}: z.array(z.record(z.string(),z.unknown()))${schema[field].required ? "" : ".optional()"}${schema[field].default? ".default("+JSON.stringify(schema[field].default)+")" : ""}`)
                break;
            case "array.ref":
                fields.push(`    ${field}: z.array(z.coerce.string())${schema[field].required ? "" : ".optional()"}`)
                break;
            case "array.fullFile":
                fields.push(`    ${field}: z.array(z.object({
                filename: z.string().optional(),
                filepath: z.string().optional(),
                size: z.number().optional(),
                mimetype: z.string().optional(),
                url: z.string().optional()
                }))${schema[field].required ? "" : ".optional()"}`)
                break;
            case "array.object":
                if(!schema[field].schema){
                    throw new Error("array.object fields must have a schema")
                }
                fields.push(`    ${field}: z.array(
z.object({${generateEntityBaseSchema(schema[field].schema)}})
    )${schema[field].required ? "" : ".optional()"}`)
                break;
            default:
                throw new Error("Unsupported type " + schema[field].type)
        }
    }
    content += fields.join(",\n")
    return content;
}

//Tipos cuyo schema base ya admite null cuando no son requeridos
const NULLABLE_TYPES = ['number', 'date', 'record', 'fullFile', 'object']

const generateEntitySchema = (entity: IEntitySchema) => {
    const schema = entity.schema
    let content: string = ""
    let fields: Array<string> = []


    for(const field in schema){



        switch (schema[field].type) {
            case "ref":
                fields.push(`${field}: z.object({_id: z.coerce.string(), ${schema[field].refDisplay ?? 'name'}: z.string()})${schema[field].required ? "" : ".nullable().optional()"}`)
                break;

            case "array.ref":
                fields.push(`${field}: z.array(z.object({_id: z.coerce.string(), ${schema[field].refDisplay ?? 'name'}: z.string()}))${schema[field].required ? "" : ".nullable().optional()"}`)
                break;
            default:
                //SQLite devuelve null en los campos opcionales sin valor
                if(!schema[field].required && !NULLABLE_TYPES.includes(schema[field].type)){
                    fields.push(`${field}: ${entity.name}BaseSchema.shape.${field}.nullable()`)
                }
                break;
        }
    }
    for(const field of ['createdAt', 'updatedAt']){
        if(!schema[field]){
            fields.push(`${field}: z.coerce.date().nullable().optional()`)
        }
    }
    content += fields.join(",\n")
    return content;
}

const generateRefImportsSchema = (schema: ISchema) => {
    let content: string = ""
    let fields: Array<string> = []


    for(const field in schema){
        if(schema[field].type === 'ref' && schema[field].ref === 'User'){
            fields.push(`import {UserSchema} from '@drax/identity-back';`)
        }else if(schema[field].type === 'ref' && schema[field].ref === 'Tenant'){
            fields.push(`import {TenantSchema} from '@drax/identity-back';`)
        }else if(schema[field].type === 'ref' || schema[field].type === 'array.ref' ){
            fields.push(`import ${schema[field].ref}Schema from './${schema[field].ref}Schema.js';`)
        }
    }
    content += fields.join("\n")
    return content;
}


export const TemplateSchema = (entity: IEntitySchema) => `
import { z } from 'zod';


const ${entity.name}BaseSchema = z.object({
  ${generateEntityBaseSchema(entity.schema)}
});

const ${entity.name}Schema = ${entity.name}BaseSchema
    .extend({
      _id: z.coerce.string(),
       ${generateEntitySchema(entity)}
    })

export default ${entity.name}Schema;
export {${entity.name}Schema, ${entity.name}BaseSchema}
`
