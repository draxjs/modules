import {IEntitySchema, ISchema} from "../../../interfaces/IEntitySchema";

const generateRenders = (schema: ISchema) => {
    let content: string = ""
    let fields: Array<string> = []

    for(const field in schema){
        if(['ref'].includes(schema[field].type) && schema[field].ref){
            fields.push(`    <template v-slot:item.${field}="{value}">{{value?.${schema[field]?.refDisplay ?? 'name'}}}</template>`)
        }
        if(['array.ref'].includes(schema[field].type) && schema[field].ref){
            fields.push(`    <template v-slot:item.${field}="{value}">{{ value?.map((v: any) => v.${schema[field]?.refDisplay ?? 'name'}).join(",") }}</template>`)
        }
        if(['date'].includes(schema[field].type) ){
            fields.push(`    <template v-slot:item.${field}="{value}">{{formatDate(value)}}</template>`)
        }
        if(['file'].includes(schema[field].type) ){
            fields.push(`    <template v-slot:item.${field}="{value}"><v-img :src="value" max-height="30px" class="my-1" /></template>`)
        }
        if(['fullFile'].includes(schema[field].type) ){
            fields.push(`    <template v-slot:item.${field}="{value}"><v-img :src="value?.url" max-height="30px" class="my-1" /></template>`)
        }
        if(['array.string', 'array.refvalue'].includes(schema[field].type) ){
            fields.push(`    <template v-slot:item.${field}="{value}"><v-chip v-for="v in value">{{v}}</v-chip></template>`)
        }
    }
    content += fields.join("\n")
    return content;
}

const generateImports = (schema: ISchema) => {
    const usesFormatDate = Object.values(schema).some(field => field.type === 'date')
    return usesFormatDate ? 'import {formatDate} from "@drax/common-front"\n' : ''
}

export const TemplateCrudComponent = (entity: IEntitySchema) => `
<script setup lang="ts">
import ${entity.name}Crud from '../../cruds/${entity.name}Crud'
import {Crud} from "@drax/crud-vue";
${generateImports(entity.schema)}</script>

<template>
  <crud :entity="${entity.name}Crud.instance">
${generateRenders(entity.schema)}
  </crud>
</template>

<style scoped>

</style>

`
