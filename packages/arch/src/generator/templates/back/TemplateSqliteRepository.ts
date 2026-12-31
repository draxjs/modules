import {IEntitySchema, ISchema} from "../../../interfaces/IEntitySchema";

function generateSearchFields(schema: ISchema) {
    let searchFields = [];
    for(const field in schema){
        if(schema[field].search){
            searchFields.push(`'${field}'`);
        }
    }
    return searchFields.join(', ');
}

//Tablas de las entidades de Drax cuyo nombre difiere del de la entidad
const DRAX_TABLES: Record<string, string> = {
    User: 'users',
    Role: 'roles',
    Tenant: 'tenants',
    UserApiKey: 'user_api_keys',
    UserSession: 'user_sessions',
    UserLoginFail: 'user_login_fails',
    Dashboard: 'dashboards',
    Audit: 'audits',
    Setting: 'settings',
}

function getRefTable(field: string, ref?: string) {
    if (!ref) {
        throw new Error(`ref field '${field}' must have a ref`)
    }
    return DRAX_TABLES[ref] ?? ref
}

function generatePopulateFields(schema: ISchema) {
    let fields = [];
    for(const field in schema){
        if(['ref','array.ref'].includes(schema[field].type)){
            fields.push(`{ field: '${field}', table: '${getRefTable(field, schema[field].ref)}', identifier: '_id' }`);
        }
    }
    return fields.join(',\n');
}

function generateBooleanFields(schema: ISchema) {
    let fields = [];
    for(const field in schema){
        if(['boolean'].includes(schema[field].type)){
            fields.push(`'${field}'`);
        }
    }
    return fields.join(', ');
}

function generateJsonFields(schema: ISchema) {
    let fields = [];
    for(const field in schema){
        if(['object', 'record', 'array.string', 'array.refvalue', 'array.number', 'array.object', 'array.record', 'array.enum', 'array.fullFile'].includes(schema[field].type)){
            fields.push(`'${field}'`);
        }
    }
    return fields.join(', ');
}

function generateFields(schema: ISchema) {
    let fields = [];
    for(const field in schema){

        switch(schema[field].type){
            case 'number':
                fields.push(`{name: "${field}", type: "NUMERIC", unique: ${!!schema[field].unique}, primary: false}`);
                break;
            default:
                fields.push(`{name: "${field}", type: "TEXT", unique: ${!!schema[field].unique}, primary: false}`);
                break;
        }
    }
    for(const field of ['createdAt', 'updatedAt']){
        if(!schema[field]){
            fields.push(`{name: "${field}", type: "TEXT", unique: false, primary: false}`);
        }
    }
    return fields.join(',\n');
}

export const TemplateSqliteRepository = (entity: IEntitySchema) => `
import {AbstractSqliteRepository} from "@drax/crud-back";
import type {I${entity.name}Repository} from '../../interfaces/I${entity.name}Repository'
import type {I${entity.name}, I${entity.name}Base} from "../../interfaces/I${entity.name}";
import {SqliteTableField} from "@drax/common-back";

class ${entity.name}SqliteRepository extends AbstractSqliteRepository<I${entity.name}, I${entity.name}Base, I${entity.name}Base> implements I${entity.name}Repository {

    protected db: any;
    protected tableName: string = '${entity.name}';
    protected dataBaseFile: string;
    protected searchFields: string[] = [${generateSearchFields(entity.schema)}];
    protected booleanFields: string[] = [${generateBooleanFields(entity.schema)}];
    protected jsonFields: string[] = [${generateJsonFields(entity.schema)}];
    protected identifier: string = '${entity.identifier || '_id'}';
    protected populateFields = [
        ${generatePopulateFields(entity.schema)}
    ]
    protected verbose: boolean = false;
    protected tableFields: SqliteTableField[] = [
        ${generateFields(entity.schema)}
    ]
  
}

export default ${entity.name}SqliteRepository
export {${entity.name}SqliteRepository}

`
