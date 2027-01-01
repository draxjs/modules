import assert from 'node:assert/strict';
import {test} from 'node:test';
import type {IEntitySchema, ISchema} from '../src/interfaces/IEntitySchema';
import {TemplateEntityCrud} from '../src/generator/templates/front/TemplateEntityCrud';
import {TemplateCrudComponent} from '../src/generator/templates/front/TemplateCrudComponent';
import {Templatei18n} from '../src/generator/templates/front/Templatei18n';
import {TemplateMongoModel} from '../src/generator/templates/back/TemplateMongoModel';
import {TemplateFastifyController} from '../src/generator/templates/back/TemplateFastifyController';
import {TemplateRoutes} from '../src/generator/templates/back/TemplateRoutes';
import {TemplateSchema} from '../src/generator/templates/back/TemplateSchema';
import {TemplateSqliteRepository} from '../src/generator/templates/back/TemplateSqliteRepository';

const entity = (schema: ISchema, options: Partial<IEntitySchema> = {}): IEntitySchema =>
    ({name: 'Example', module: 'test', schema, ...options});

const count = (source: string, text: string) => source.split(text).length - 1;

test('SQLite declares each column once, with explicit unique and timestamps', () => {
    const source = TemplateSqliteRepository(entity({price: {type: 'number'}, code: {type: 'string', unique: true}}));
    assert.equal(count(source, 'name: "price"'), 1);
    assert.ok(source.includes('{name: "price", type: "NUMERIC", unique: false, primary: false}'));
    assert.ok(source.includes('{name: "code", type: "TEXT", unique: true, primary: false}'));
    assert.doesNotMatch(source, /unique: undefined/);
    assert.equal(count(source, 'name: "createdAt"'), 1);
    assert.equal(count(source, 'name: "updatedAt"'), 1);
});

test('SQLite populates references from the table of the referenced entity', () => {
    const source = TemplateSqliteRepository(entity({
        maker: {type: 'ref', ref: 'Brand'},
        createdBy: {type: 'ref', ref: 'User'},
        tenant: {type: 'ref', ref: 'Tenant'},
    }));
    assert.ok(source.includes("field: 'maker', table: 'Brand'"));
    assert.ok(source.includes("field: 'createdBy', table: 'users'"));
    assert.ok(source.includes("field: 'tenant', table: 'tenants'"));
});

test('controller uses the configured tenant and user fields', () => {
    const schema: ISchema = {company: {type: 'ref', ref: 'Tenant'}, owner: {type: 'ref', ref: 'User'}};
    const source = TemplateFastifyController(entity(schema, {tenantField: 'company', userField: 'owner'}));
    assert.ok(source.includes('this.tenantField = "company"'));
    assert.ok(source.includes('this.userField = "owner"'));
    assert.equal(count(source, '= true;'), 6);
    assert.equal(count(TemplateFastifyController(entity(schema)), '= false;'), 6);
    assert.ok(TemplateFastifyController(entity({createdBy: {type: 'ref', ref: 'User'}})).includes('this.userField = "createdBy"'));
    assert.throws(() => TemplateFastifyController(entity(schema, {userField: 'missing'})), /userField 'missing'/);
});

test('PATCH documents a partial body and PUT keeps the complete one', () => {
    const source = TemplateRoutes(entity({name: {type: 'string'}}));
    assert.match(source, /fastify\.patch\([^\n]+schemas\.updatePartialSchema/);
    assert.match(source, /fastify\.put\([^\n]+schemas\.updateSchema/);
});

test('Zod only requires an object when the field is required, and defaults refDisplay to name', () => {
    const nested: ISchema = {city: {type: 'string'}};
    const source = TemplateSchema(entity({
        optional: {type: 'object', schema: nested},
        mandatory: {type: 'object', required: true, schema: nested},
        brand: {type: 'ref', ref: 'Brand'},
    }));
    assert.match(source, /optional: z\.object\([^\n]+\}\)\.optional\(\)\.nullable\(\)/);
    assert.match(source, /mandatory: z\.object\([^\n]+\}\),/);
    assert.match(source, /brand: z\.object\(\{_id: z\.coerce\.string\(\), name: z\.string\(\)\}\)/);
    assert.doesNotMatch(TemplateCrudComponent(entity({brand: {type: 'ref', ref: 'Brand'}})), /undefined/);
});

test('EntityCrud generates real defaults, column widths, export headers and rules', () => {
    const source = TemplateEntityCrud(entity({
        active: {type: 'boolean', required: true, mdCol: 6, smCol: 12},
        address: {type: 'object', schema: {
            city: {type: 'string'}, zip: {type: 'string', default: 'X1'}, floor: {type: 'number'},
            geo: {type: 'object', schema: {label: {type: 'string'}}},
        }},
    }));
    assert.ok(source.includes(`default:{"city":'',"zip":'X1',"floor":null,"geo":{"label":''}}`));
    assert.match(source, /name:'active'[^}]+sm: 12,md: 6/);
    assert.ok(source.includes("['_id', ...this.fields.filter(field => field.type !== 'password').map(field => field.name)]"));
    const rule = new Function(`return ${source.match(/active: \[(.+)\]/)![1].replace('(v: any)', '(v)')}`)();
    assert.equal(rule(false), true);
    assert.equal(rule(0), true);
    assert.equal(rule(null), 'validation.required');
});

test('a self reference does not import its own crud', () => {
    const source = TemplateEntityCrud(entity({parent: {type: 'ref', ref: 'Example'}, brand: {type: 'ref', ref: 'Brand'}}));
    assert.doesNotMatch(source, /import ExampleCrud/);
    assert.ok(source.includes('Example: ExampleCrud.instance'));
    assert.ok(source.includes('import BrandCrud from "./BrandCrud"'));
});

test('generated front code has no unused declarations', () => {
    assert.doesNotMatch(TemplateEntityCrud(entity({name: {type: 'string'}})), /useCrudStore|store/);
    assert.doesNotMatch(TemplateCrudComponent(entity({name: {type: 'string'}})), /formatDate/);
    const withDate = TemplateCrudComponent(entity({birthdate: {type: 'date'}}));
    assert.equal(count(withDate, 'import {formatDate} from "@drax/common-front"'), 1);
    assert.ok(withDate.includes('{{formatDate(value)}}'));
});

test('array.ref, array.fullFile and repeated subfields generate code that compiles', () => {
    const nested: ISchema = {city: {type: 'string'}};
    const source = entity({
        brands: {type: 'array.ref', ref: 'Brand'},
        files: {type: 'array.fullFile'},
        home: {type: 'object', schema: nested},
        offices: {type: 'array.object', schema: nested},
    });
    assert.ok(TemplateCrudComponent(source).includes('value?.map((v: any) => v.name)'));
    assert.match(TemplateMongoModel(source), /files: \[\{\s+filename:/);
    assert.equal(count(Templatei18n(source), "city:'city'"), 2); // one per language
});
