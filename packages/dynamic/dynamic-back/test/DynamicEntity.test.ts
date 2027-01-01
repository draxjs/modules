import assert from 'node:assert/strict';
import {after, before, describe, it} from 'node:test';
import Fastify from 'fastify';
import multipart from '@fastify/multipart';
import {COMMON, CommonConfig, DraxConfig, mongoose} from '@drax/common-back';
import {CrudEventEmitter} from '@drax/crud-back';
import type {IDraxCrudEvent} from '@drax/crud-share';
import {Rbac, TenantPermissions} from '@drax/identity-back';
import {dynamicRecordSchema} from '@drax/dynamic-share';
import {
    DynamicEntityPermissions, DynamicEntityRecordPermissions, DynamicEntityRoutes,
    DynamicEntityRecordRoutes, migrateDynamicForms,
} from '../src/index.js';
import {DynamicEntityInputSchema} from '../src/schemas/DynamicEntitySchema.js';

const path = '/api/dynamic-entities';
const records = path + '/global/orders/records';
const tenantA = new mongoose.Types.ObjectId();
const tenantB = new mongoose.Types.ObjectId();
const config = [{name: 'label', label: 'Label', type: 'string', required: true, searchable: true, filterable: true},
    {name: 'amount', label: 'Amount', type: 'number', default: 0, sortable: true, filterable: true, groupable: true}];
const definition = {identifier: 'orders', label: 'Orders', collection: 'orders', fields: config};
const {View, Create, Update, Delete, DeleteAll} = DynamicEntityRecordPermissions;
const permissions = [View, Create, Update, Delete];
const definitions = Object.values(DynamicEntityPermissions);
const scopedDefinitions = definitions.filter(permission => permission !== DynamicEntityPermissions.CreateGlobal);

it('saves plain-text defaults as entered and rejects those that never apply', () => {
    const fields = [
        {name: 'label', label: 'Label', type: 'longString', default: 'Texto sin comillas'},
        {name: 'amount', label: 'Amount', type: 'number', default: '42'},
        {name: 'legacy', label: 'Legacy', type: 'boolean', default: false},
    ];
    const input = DynamicEntityInputSchema.parse({...definition, fields});
    assert.deepEqual(input.fields.map(field => field.default), fields.map(field => field.default));
    const records = dynamicRecordSchema(input.fields, true);
    assert.deepEqual(records.parse({}), {label: 'Texto sin comillas', amount: 42, legacy: false});
    for (const field of [{type: 'number', default: 'abc'}, {type: 'boolean', default: 'si'}, {type: 'date', default: '31/02/2026'},
        {type: 'enum', options: ['A'], default: 'B'}, {type: 'string', maxLength: 2, default: 'abc'}]) {
        const result = DynamicEntityInputSchema.safeParse({...definition, fields: [{name: 'extra', label: 'Extra', ...field}]});
        assert.deepEqual(result.error?.issues.map(({path, message}) => [path.join('.'), message]),
            [['fields.0.default', 'validation.dynamic_default']]);
    }
});

describe('DynamicEntity with Fastify and MongoDB', () => {
    const server = Fastify();
    const sessions: Record<string, {permissions: string[]; tenantId?: string}> = {
        admin: {permissions: definitions},
        adminA: {permissions: [...scopedDefinitions, TenantPermissions.Manage, ...permissions], tenantId: tenantA.toHexString()},
        adminB: {permissions: [...scopedDefinitions, ...permissions], tenantId: tenantB.toHexString()},
        tenantManager: {permissions: [...definitions, TenantPermissions.Manage]},
        scopedManager: {permissions: [...scopedDefinitions, TenantPermissions.Manage]},
        manageOnly: {permissions: [DynamicEntityPermissions.Manage]},
        globalOnly: {permissions: [DynamicEntityPermissions.CreateGlobal]},
        reader: {permissions: [DynamicEntityPermissions.View]},
        editor: {permissions: [DynamicEntityPermissions.Update, TenantPermissions.Manage]},
        a: {permissions, tenantId: tenantA.toHexString()},
        b: {permissions, tenantId: tenantB.toHexString()},
        view: {permissions: [View], tenantId: tenantA.toHexString()},
        create: {permissions: [Create], tenantId: tenantA.toHexString()},
        bulkDelete: {permissions: [View, DeleteAll], tenantId: tenantA.toHexString()},
        noTenant: {permissions},
    };
    let definitionId: string;
    let recordA: string;
    let recordB: string;

    before(async () => {
        const uri = process.env.DYNAMIC_TEST_MONGO_URI;
        assert(uri, 'Set DYNAMIC_TEST_MONGO_URI to a local MongoDB server for integration tests');
        await mongoose.connect(uri, {dbName: `dynamic_test_${new mongoose.Types.ObjectId()}`});
        await mongoose.connection.db.collection('DynamicEntity').createIndex({identifier: 1}, {unique: true});
        DraxConfig.set(CommonConfig.DbEngine, COMMON.DB_ENGINES.MONGODB);
        await mongoose.connection.db.collection('tenants').insertMany([
            {_id: tenantA, name: 'Tenant A'}, {_id: tenantB, name: 'Tenant B'},
        ]);
        // Zuite documents its routes with Fastify schemas and validates at runtime with Zod.
        server.setValidatorCompiler(() => () => true);
        server.addHook('onRequest', async request => {
            const session = sessions[String(request.headers.authorization)];
            request.rbac = session
                ? new Rbac({id: 'test-user', username: 'test-user', roleId: 'test-role', tenantId: session.tenantId},
                    {_id: 'test-role', name: 'Test role', readonly: false, permissions: session.permissions})
                : new Rbac(null, null);
        });
        await server.register(multipart);
        await server.register(DynamicEntityRoutes);
        await server.register(DynamicEntityRecordRoutes);
        await server.ready();
    });

    after(async () => {
        await server.close();
        if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
        await mongoose.disconnect();
    });

    type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    async function request(method: Method, url: string, auth = 'a', payload?: object, status = 200) {
        const response = await server.inject({method, url, headers: {authorization: auth}, payload});
        assert.equal(response.statusCode, status, response.body);
        return response.json();
    }

    it('requires CreateGlobal to create without a tenant or remove an assigned tenant', async () => {
        const required = [{field: 'tenant', reason: 'validation.required'}];
        for (const tenant of [undefined, null]) {
            const result = await request('POST', path, 'scopedManager', {...definition, tenant}, 422);
            assert.deepEqual(result.inputErrors, required);
        }

        const draft = await request('POST', path, 'adminA', definition);
        assert.equal(draft.tenant, tenantA.toHexString());
        const url = path + '/' + draft._id;
        const result = await request('PUT', url, 'scopedManager', {...definition, tenant: null}, 422);
        assert.deepEqual(result.inputErrors, required);
        const updated = await request('PUT', url, 'scopedManager', definition);
        assert.equal(updated.tenant, draft.tenant);
        await request('DELETE', url, 'adminA');

        const assigned = await request('POST', path, 'scopedManager', {...definition, tenant: tenantB.toHexString()});
        assert.equal(assigned.tenant, tenantB.toHexString());
        await request('DELETE', path + '/' + assigned._id, 'scopedManager');
    });

    it('checks definition permissions independently of Manage and CreateGlobal', async () => {
        await request('GET', path, 'manageOnly', undefined, 403);
        await request('POST', path, 'manageOnly', definition, 403);
        await request('POST', path, 'globalOnly', definition, 403);
        await request('GET', path + '/tenants', 'editor');
        const draft = await request('POST', path, 'admin', {...definition, tenant: null});
        assert.equal(draft.tenant, null);
        const url = path + '/' + draft._id;
        await request('GET', url, 'reader');
        await request('PUT', url, 'reader', definition, 403);
        await request('POST', url + '/publish', 'reader', {}, 403);
        await request('DELETE', url, 'reader', undefined, 403);
        await request('PUT', url, 'editor', {...definition, tenant: null});
        await request('DELETE', url, 'admin');
    });

    it('reports each missing multiple choice list on create and edit until corrected', async () => {
        const fields = ['colors', 'sizes', 'styles'].map((name, i) => ({
            name, label: name, type: 'array.enum', options: [undefined, [], ['', '  ']][i],
        }));
        const valid = {...definition, fields: fields.map(field => ({...field, options: ['A']}))};
        const expected = fields.map(({name}, i) => ({
            field: `fields.${i}.options`, reason: 'validation.dynamic_multiple_options_required',
            value: {message: name + ': tenés que ingresar al menos una opción en Valores permitidos'},
        }));
        const created = await request('POST', path, 'admin', {...definition, fields}, 422);
        assert.deepEqual(created.inputErrors, expected);
        const draft = await request('POST', path, 'admin', valid);
        const url = path + '/' + draft._id;
        const edited = await request('PUT', url, 'admin', {...definition, fields}, 422);
        assert.deepEqual(edited.inputErrors, expected);
        assert.equal(edited.message, expected.map(error => error.value.message).join(', '));
        await request('PUT', url, 'admin', valid);
        await request('DELETE', url, 'admin');
    });

    it('keeps other option errors when a nested multiple choice list is empty', async () => {
        const fields = [
            {name: 'colors', label: 'Colors', type: 'array.enum', options: ['  ']},
            {name: 'sizes', label: 'Sizes', type: 'array.enum', options: ['A', 'A']},
            {name: 'brands', label: 'Brands', type: 'array.enum', options: ['A', '']},
            {name: 'style', label: 'Style', type: 'enum', options: []},
        ];
        const result = await request('POST', path, 'admin', {
            ...definition, fields: [{name: 'details', label: 'Details', type: 'object', fields}],
        }, 422);
        assert.deepEqual(result.inputErrors, [
            {field: 'fields.0.fields.0.options', reason: 'validation.dynamic_multiple_options_required',
                value: {message: 'colors: tenés que ingresar al menos una opción en Valores permitidos'}},
            {field: 'fields.0.fields.1.options', reason: 'validation.dynamic_field_option'},
            {field: 'fields.0.fields.2.options.1', reason: 'validation.required'},
            {field: 'fields.0.fields.3.options', reason: 'validation.dynamic_multiple_options_required',
                value: {message: 'style: tenés que ingresar al menos una opción en Valores permitidos'}},
        ]);
    });

    it('returns translation keys for invalid entity definitions and nested fields', async () => {
        const invalidLabels = await request('POST', path, 'admin', {
            ...definition, label: '   ', fields: [
                {name: 'details', label: 'Details', type: 'object', fields: [{...config[0], label: ''}]},
            ],
        }, 422);
        assert.deepEqual(invalidLabels.inputErrors, [
            {field: 'label', reason: 'validation.required'},
            {field: 'fields.0.fields.0.label', reason: 'validation.required'},
        ]);

        const invalid = await request('POST', path, 'admin', {
            ...definition, identifier: 'a'.repeat(65), label: 'A'.repeat(161), tags: [1], fields: [
                {...config[0], name: 'invalid.name', minLength: -1, dateFormat: 'other'},
            ],
        }, 422);
        assert.deepEqual(invalid.inputErrors, [
            {field: 'identifier', reason: 'validation.dynamic_identifier_length'},
            {field: 'label', reason: 'validation.dynamic_label_length'},
            {field: 'tags.0', reason: 'validation.invalid'},
            {field: 'fields.0.name', reason: 'validation.dynamic_field_name'},
            {field: 'fields.0.dateFormat', reason: 'validation.dynamic_date_format'},
            {field: 'fields.0.minLength', reason: 'validation.dynamic_field_length'},
        ]);
    });

    it('reserves its collection and recovers interrupted publication', async () => {
        await request('POST', path, 'a', definition, 403);
        await request('POST', path, 'admin', {...definition, fields: [...config, config[0]]}, 422);
        const invalidIdentifier = await request('POST', path, 'admin', {...definition, identifier: 'testunder_score'}, 422);
        assert.deepEqual(invalidIdentifier.inputErrors, [{field: 'identifier', reason: 'validation.dynamic_identifier_format'}]);
        for (const collection of [undefined, null, '', '   ']) {
            const missing = await request('POST', path, 'admin', {...definition, collection}, 422);
            assert.deepEqual(missing.inputErrors, [{field: 'collection', reason: 'validation.required'}]);
        }
        const invalid = await request('POST', path, 'admin', {...definition, collection: 'Orders-2026'}, 422);
        assert.deepEqual(invalid.inputErrors, [{field: 'collection', reason: 'validation.dynamic_collection'}]);
        const description = 'Order processing instructions.\n' + 'Keep the original receipt. '.repeat(30);
        const tags = ['sales', 'operations'];
        const dto = await request('POST', path, 'admin', {...definition, description, tags});
        assert.equal(dto.collection, 'dynamic_global_orders');
        assert.equal(dto.description, description);
        assert.deepEqual(dto.tags, tags);
        definitionId = dto._id;
        const missingUpdate = await request('PUT', path + '/' + definitionId, 'admin', {...definition, collection: ''}, 422);
        assert.deepEqual(missingUpdate.inputErrors, [{field: 'collection', reason: 'validation.required'}]);
        const duplicate = await request('POST', path, 'admin', {
            ...definition, identifier: 'other-orders', label: 'Other orders',
        }, 409);
        assert.deepEqual(duplicate.inputErrors, [{field: 'collection', reason: 'validation.unique'}]);
        await request('POST', path, 'admin', {...definition, collection: 'other_collection'}, 422);
        await request('GET', records, 'a', undefined, 404);
        await mongoose.connection.db.createCollection('dynamic_global_orders');
        await request('POST', path + '/' + definitionId + '/publish', 'admin', {}, 409);

        // Simulate a process stopping after creating and marking the collection.
        await mongoose.connection.db.collection('dynamic_global_orders').drop();
        await mongoose.connection.db.collection('DynamicEntity').updateOne(
            {_id: new mongoose.Types.ObjectId(definitionId)}, {$set: {provisioning: true}},
        );
        await mongoose.connection.db.createCollection('dynamic_global_orders', {validator: {$jsonSchema: {
            bsonType: 'object', required: ['tenant'], properties: {tenant: {bsonType: 'objectId'}},
            description: 'DynamicEntity:' + definitionId,
        }}});
        await request('POST', path + '/' + definitionId + '/publish', 'admin', {});
        const indexes = await mongoose.connection.db.collection('dynamic_global_orders').indexes();
        assert(indexes.some(index => index.key.tenant === 1));
        const meta = await request('GET', path + '/global/orders/metadata');
        assert.equal(meta.description, description);
        assert.equal(meta.collection, undefined);
        assert.equal(meta.permissions.create, true);
    });

    it('checks record permissions before processing the request', async () => {
        await request('GET', path + '/catalog', 'anonymous', undefined, 401);
        await request('GET', path + '/global/orders/metadata', 'create', undefined, 403);
        await request('GET', records + '?page=0', 'create', undefined, 403);
        await request('GET', records + '?page=0', 'view', undefined, 400);
        await request('POST', records + '/import', 'view', [], 403);
        await request('GET', records + '/export', 'create', undefined, 403);
        await request('GET', records + '/files/' + new mongoose.Types.ObjectId(), 'admin', undefined, 403);
        const metadata = await request('GET', path + '/global/orders/metadata', 'view');
        assert.deepEqual(metadata.permissions, {view: true, create: false, update: false, delete: false, deleteAll: false});
    });

    it('enforces the tenant in reads, queries and writes and applies defaults only on create', async () => {
        assert.equal((await request('GET', records, 'noTenant')).total, 0);
        await request('POST', records, 'view', {label: 'Rejected'}, 403);
        await request('GET', records, 'create', undefined, 403);
        await request('POST', records, 'a', {label: 'Forged', tenant: tenantB}, 422);
        const a = await request('POST', records, 'a', {label: 'Located', amount: 15});
        const b = await request('POST', records, 'b', {label: 'Located separately'});
        recordA = a._id;
        recordB = b._id;
        assert.equal(a.tenant, tenantA.toHexString());
        assert.equal(b.amount, 0);
        await request('GET', records + '/' + recordB, 'a', undefined, 404);
        await request('GET', records + '/ids/' + recordB, 'a', undefined, 404);
        const visible = await request('GET', records + '/ids/' + [recordA, recordB].join(','));
        assert.deepEqual(visible.map(record => record._id), [recordA]);
        await request('DELETE', records + '/' + recordB, 'a', undefined, 404);
        await request('PUT', records + '/' + recordB, 'a', {label: 'Rejected'}, 404);
        await request('PATCH', records + '/' + recordB, 'a', {amount: 16}, 404);
        await request('PUT', records + '/' + recordA, 'a', {amount: 1}, 422);
        await request('PATCH', records + '/' + recordA, 'a', {label: 'Located again'});
        const replaced = await request('PUT', records + '/' + recordA, 'a', {label: 'Located again'});
        assert.equal(replaced.amount, 15);
        assert.equal((await request('GET', records + '?search=Located&filters=amount;eq;15;team|label;like;Located;team')).total, 1);
        await request('GET', records + '?filters=tenant;eq;' + tenantB, 'a', undefined, 400);
        assert.deepEqual(await request('GET', records + '/group-by?fields=amount'), [{count: 1, amount: 15}]);

        const extra = {name: 'verified', label: 'Verified', type: 'boolean', default: false};
        await request('PUT', path + '/' + definitionId, 'admin', {...definition, fields: [config[0]]}, 409);
        const edited = await request('PUT', path + '/' + definitionId, 'admin', {
            ...definition, collection: 'orders', description: '', tags: [], fields: [...config, extra],
        });
        assert.equal(edited.collection, 'dynamic_global_orders');
        const updatedDefinition = await request('GET', path + '/' + definitionId, 'admin');
        assert.equal(updatedDefinition.description, '');
        assert.deepEqual(updatedDefinition.tags, []);
        const patched = await request('PATCH', records + '/' + recordA, 'a', {label: 'Located again'});
        assert.equal(patched.verified, undefined);
        await request('POST', path + '/' + definitionId + '/archive', 'admin', {});
        await request('GET', records, 'a', undefined, 404);
        await request('POST', path + '/' + definitionId + '/publish', 'admin', {});
        assert.equal((await request('GET', records + '/' + recordA)).amount, 15);
    });

    it('keeps concurrent record queries scoped to their tenant', async () => {
        const [found, searched, one, byField, oneByField] = await Promise.all([
            request('GET', records + '/find?limit=1&search=Located', 'a'),
            request('GET', records + '/search?search=Located', 'b'),
            request('GET', records + '/find-one?search=Located', 'a'),
            request('GET', records + '/find-by/label/Located%20separately', 'b'),
            request('GET', records + '/find-one-by/label/Located%20again', 'a'),
        ]);
        assert.deepEqual(found.map(item => item._id), [recordA]);
        assert.deepEqual(searched.map(item => item._id), [recordB]);
        assert.equal(one._id, recordA);
        assert.deepEqual(byField.map(item => item._id), [recordB]);
        assert.equal(oneByField._id, recordA);
    });

    it('deletes all records in the active tenant only with the bulk delete permission', async () => {
        const entity = await request('POST', path, 'admin', {
            ...definition, identifier: 'bulk-orders', label: 'Bulk orders', collection: 'bulk_orders',
        });
        await request('POST', `${path}/${entity._id}/publish`, 'admin', {});
        const base = `${path}/global/bulk-orders`;
        const url = base + '/records';
        const first = await request('POST', url, 'a', {label: 'First'});
        await request('POST', url, 'a', {label: 'Second'});
        const otherTenant = await request('POST', url, 'b', {label: 'Other tenant'});
        const withoutTenant = await request('POST', url, 'noTenant', {label: 'No tenant'});

        assert.equal((await request('GET', base + '/metadata', 'a')).permissions.deleteAll, false);
        assert.equal((await request('GET', base + '/metadata', 'bulkDelete')).permissions.deleteAll, true);
        await request('DELETE', url + '/all', 'anonymous', undefined, 401);
        await request('DELETE', url + '/all', 'a', undefined, 403);
        await request('DELETE', url + '/' + first._id, 'bulkDelete', undefined, 403);
        assert.equal((await request('GET', url)).total, 2);

        assert.deepEqual(await request('DELETE', url + '/all?search=First', 'bulkDelete'), {deletedCount: 2});
        assert.deepEqual(await request('DELETE', url + '/all', 'bulkDelete'), {deletedCount: 0});
        assert.equal((await request('GET', url)).total, 0);
        assert.equal((await request('GET', url + '/' + otherTenant._id, 'b'))._id, otherTenant._id);
        assert.equal((await request('GET', url + '/' + withoutTenant._id, 'noTenant'))._id, withoutTenant._id);
        assert.equal((await request('GET', records + '/' + recordA))._id, recordA);
    });

    it('protects published fields according to records across all tenants', async () => {
        const input = {...definition, identifier: 'checks', label: 'Checks', collection: 'checks'};
        const created = await request('POST', path, 'admin', input);
        const url = path + '/' + created._id;
        await request('POST', url + '/publish', 'admin', {});
        const check = url + '/has-records';
        await request('GET', check, 'reader', undefined, 403);
        assert.deepEqual(await request('GET', check, 'admin'), {hasRecords: false});
        const save = (fields: object[], status = 200) => request('PUT', url, 'admin', {...input, fields}, status);
        await save([config[0]], 409);
        const extra = {name: 'code', label: 'Code', type: 'string', required: true};
        const fields = [{...config[0], required: false}, {...config[1], required: true}, extra];
        const edited = await save(fields);
        assert.deepEqual(edited.fields.map((field: {required: boolean}) => field.required), [false, true, true]);

        await request('POST', path + '/global/checks/records', 'a', {amount: 1, code: 'A'});
        assert.deepEqual(await request('GET', check, 'admin'), {hasRecords: true});
        await save([...fields, {...extra, name: 'other'}], 409);
        await save([config[0], ...fields.slice(1)], 409);
        await save([fields[0], config[1], extra], 409);
        await save([{...fields[0], default: 'changed'}, ...fields.slice(1)], 409);
        await save([...fields.slice(0, 2), {...extra, indexed: true}], 409);
        await save([...fields.slice(0, 2), {...extra, unique: true}], 409);
        const updated = await save([{...fields[0], label: 'Title', searchable: false, column: true},
            ...fields.slice(1), {...extra, name: 'other', required: false}]);
        assert.equal(updated.fields[0].searchable, false);
        assert.equal(updated.fields[0].column, true);
        assert.equal(updated.fields[0].label, 'Title');
        assert.equal(updated.fields.length, 4);
    });

    it('creates configured indexes and uses the selected date formats across records and CSV', async () => {
        const temporal = {
            identifier: 'calendar', label: 'Calendar', collection: 'calendar', fields: [
                {name: 'day', label: 'Day', type: 'date', dateFormat: 'iso', indexed: true},
                {name: 'startsAt', label: 'Start', type: 'datetime', dateFormat: 'dmy', indexed: true, filterable: true, groupable: true},
                {name: 'endsAt', label: 'End', type: 'datetime', dateFormat: 'iso'},
                {name: 'yearFirst', label: 'Year-first', type: 'datetime', dateFormat: 'ymd', filterable: true},
                {name: 'yearFirstDay', label: 'Year-first day', type: 'date', dateFormat: 'ymd'},
                {name: 'details', label: 'Details', type: 'object', fields: [
                    {name: 'due', label: 'Due', type: 'date', dateFormat: 'mdy', indexed: true, unique: true},
                ]},
                {name: 'tags', label: 'Tags', type: 'array.string', indexed: true},
            ],
        };
        const created = await request('POST', path, 'admin', temporal);
        const definitionPath = path + '/' + created._id;
        await request('POST', definitionPath + '/publish', 'admin', {});
        const collection = mongoose.connection.db.collection(created.collection);
        const indexes = await collection.indexes();
        for (const field of ['day', 'startsAt', 'details.due', 'tags']) {
            const matches = indexes.filter(index => index.key.tenant === 1 && index.key[field] === 1);
            assert.equal(matches.length, 1);
            assert.equal(Boolean(matches[0].unique), field === 'details.due');
        }
        assert(!indexes.some(index => index.key.endsAt));

        const url = path + '/global/calendar/records';
        const input = {
            yearFirst: '2026/12/03 08:30:20.125', day: '2026-12-03T08:00:00Z', startsAt: '03/12/2026 08:30:20.125',
            endsAt: '2026-12-03T10:35:00+02:00', yearFirstDay: '2026/12/03', details: {due: '12/04/2026'}, tags: ['event'],
        };
        const record = await request('POST', url, 'a', input);
        assert.equal(record.day, '2026-12-03');
        assert.equal(record.startsAt, input.startsAt);
        assert.equal(record.endsAt, '2026-12-03T08:35:00.000Z');
        assert.equal(record.yearFirstDay, input.yearFirstDay);
        assert.equal(record.details.due, input.details.due);
        const stored = await collection.findOne({_id: new mongoose.Types.ObjectId(record._id)});
        assert.deepEqual(stored?.day, new Date('2026-12-03T00:00:00Z'));
        assert.deepEqual(stored?.startsAt, new Date('2026-12-03T08:30:20.125Z'));
        await request('PATCH', url + '/' + record._id, 'a', {startsAt: '03/12/2026'}, 422);
        await request('PATCH', url + '/' + record._id, 'a', {startsAt: '31/02/2026 08:30:20'}, 422);
        const filter = new URLSearchParams({filters: `startsAt;eq;${encodeURIComponent(input.startsAt)}`});
        assert.equal((await request('GET', url + '?' + filter)).items[0].startsAt, input.startsAt);
        assert.deepEqual(await request('GET', url + '/group-by?fields=startsAt'), [{startsAt: '03/12/2026 00:00:00', count: 1}]);

        const exported = await request('GET', url + '/export?format=CSV&headers=day,startsAt,endsAt,yearFirstDay,details.due');
        const {content} = await request('GET', exported.url + '?encoding=json');
        assert.match(content, /2026-12-03;03\/12\/2026 08:30:20\.125;2026-12-03T08:35:00\.000Z;2026\/12\/03;12\/04\/2026/);
        const boundary = 'dynamic-calendar-export';
        const upload = await server.inject({
            method: 'POST', url: url + '/import?format=CSV',
            headers: {authorization: 'b', 'content-type': `multipart/form-data; boundary=${boundary}`},
            payload: `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="calendar.csv"\r\n` +
                `Content-Type: text/csv\r\n\r\n${content}\r\n--${boundary}--\r\n`,
        });
        assert.equal(upload.statusCode, 200, upload.body);
        assert.equal(upload.json().successCount, 1);
        assert.equal(upload.json().identifiedHeaders, 5);

        const fields = temporal.fields.map(field => field.name === 'startsAt' ? {...field, dateFormat: 'ymd'} : field);
        await request('PUT', definitionPath, 'admin', {...temporal, fields}, 409);
        assert.equal((await request('GET', url + '/' + record._id)).startsAt, input.startsAt);

        const yearFirstFilter = new URLSearchParams({filters: `yearFirst;eq;${encodeURIComponent(input.yearFirst)}`});
        assert.equal((await request('GET', url + '?' + yearFirstFilter)).items[0].yearFirst, input.yearFirst);
        await request('PATCH', url + '/' + record._id, 'a', {yearFirst: '2026/02/31 08:30:20'}, 422);
        await request('PATCH', url + '/' + record._id, 'a', {yearFirst: '2026/12/03'}, 422);
        await request('PUT', definitionPath, 'admin', {
            ...temporal, fields: temporal.fields.map(field => field.name === 'day' ? {...field, indexed: false} : field),
        }, 409);
    });

    it('scopes export files and import reports to the entity, tenant and operation permission', async () => {
        const exported = await request('GET', records + '/export?format=CSV&headers=label,amount&headersTranslate=', 'view');
        assert.equal(exported.rowCount, 1);
        const csv = await request('GET', exported.url + '?encoding=json', 'view');
        assert.match(csv.content, /Located again;15/);
        await request('GET', exported.url, 'b', undefined, 404);
        await request('GET', exported.url, 'create', undefined, 404);

        const upload = await importCsv('label;amount\nCopied;3\nRejected;bad');
        assert.equal(upload.successCount, 1);
        assert.equal(upload.errorCount, 1);
        assert.equal(upload.separator, ';');
        assert.deepEqual(upload.headers, ['label', 'amount']);
        assert.equal(upload.totalHeaders, 2);
        assert.equal(upload.identifiedHeaders, 2);

        const imported = await request('POST', records + '/import', 'create', [{label: 'Imported', tenant: tenantB}, {}]);
        assert.equal(imported.successCount, 1);
        assert.equal(imported.errorCount, 1);
        assert.equal('separator' in imported, false);
        assert.equal('totalHeaders' in imported, false);
        assert.equal((await request('GET', imported.url, 'create'))[1].status, 'error');
        await request('GET', imported.url, 'view', undefined, 404);
        await request('GET', imported.url, 'b', undefined, 404);
    });

    async function publish(identifier: string, fields: object[]) {
        const entity = await request('POST', path, 'admin', {identifier, label: identifier, collection: identifier, fields});
        await request('POST', `${path}/${entity._id}/publish`, 'admin', {});
        return {entity, url: `${path}/global/${identifier}/records`};
    }

    async function captureEvents(action: () => Promise<unknown>) {
        const events: IDraxCrudEvent[] = [];
        const listener = (event: IDraxCrudEvent) => events.push(event);
        CrudEventEmitter.getInstance().on('crud:event', listener);
        try {
            await action();
        } finally {
            CrudEventEmitter.getInstance().off('crud:event', listener);
        }
        return events;
    }

    it('limits indexed fields and recovers drafts blocked by the MongoDB limit', async () => {
        const fields = Array.from({length: 63}, (_, index) => ({
            name: 'f' + index, label: 'F' + index, type: 'string', indexed: index % 2 === 0, unique: index % 2 === 1,
        }));
        const input = {identifier: 'indexes', label: 'Indexes', collection: 'indexes', fields};
        const expected = [{field: 'fields', reason: 'validation.dynamic_indexes_limit'}];
        assert.deepEqual((await request('POST', path, 'admin', input, 422)).inputErrors, expected);

        const draft = await request('POST', path, 'admin', {...input, fields: fields.slice(1)});
        const url = path + '/' + draft._id;
        // Simulate a draft blocked before the limit was validated.
        const stored = mongoose.connection.db.collection('DynamicEntity');
        const filter = {_id: new mongoose.Types.ObjectId(draft._id)};
        await stored.updateOne(filter, {$set: {fields, provisioning: true}});
        await mongoose.connection.db.createCollection(draft.collection, {validator: {$jsonSchema: {
            bsonType: 'object', required: ['tenant'], properties: {tenant: {bsonType: ['objectId', 'null']}},
            description: 'DynamicEntity:' + draft._id,
        }}});
        const collection = mongoose.connection.db.collection(draft.collection);
        await assert.rejects(collection.createIndexes(Array.from({length: 64}, (_, index) => ({key: {['f' + index]: 1}}))));
        assert.equal((await collection.indexes()).length, 1);
        await request('PUT', url, 'admin', {...input, fields: fields.slice(1)}, 409);
        assert.deepEqual((await request('POST', url + '/publish', 'admin', {}, 422)).inputErrors, expected);
        await request('PUT', url, 'admin', {...input, fields: fields.slice(1)});
        assert.equal((await request('POST', url + '/publish', 'admin', {})).status, 'published');
        assert.equal((await collection.indexes()).length, 64);
    });

    it('filters fields whose names contain accents and symbols', async () => {
        const names = ['Año', 'sub-tipo', 'Código (á)/#:'.replace(' ', '_')];
        const {url} = await publish('symbols', [
            ...names.map(name => ({name, label: name, type: 'string', filterable: true})),
            {name: 'hidden', label: 'Hidden', type: 'string'},
        ]);
        const match = await request('POST', url, 'a', Object.fromEntries(names.map(name => [name, 'ñ|;'])));
        await request('POST', url, 'a', Object.fromEntries(names.map(name => [name, 'other'])));
        const query = (filters: string) => url + '?' + new URLSearchParams({filters});
        const value = encodeURIComponent('ñ|;');
        for (const name of names) {
            assert.deepEqual((await request('GET', query(`${name};eq;${value}`))).items.map(item => item._id), [match._id]);
            const field = encodeURIComponent(name);
            assert.deepEqual((await request('GET', `${url}/find-by/${field}/${value}`)).map(item => item._id), [match._id]);
            assert.equal((await request('GET', `${url}/find-one-by/${field}/${value}`))._id, match._id);
        }
        // An omitted value is ignored without shifting the fields of the other filters.
        const combined = `Año;eq;|sub-tipo;eq;${value};one|Año;eq;missing;one`;
        assert.deepEqual((await request('GET', query(combined))).items.map(item => item._id), [match._id]);
        for (const filters of ['Año', ';eq;x', 'Año;eq;x|', 'Año;where;x', '0;eq;x', 'hidden;eq;x', 'Año;eq;x;g;extra']) {
            await request('GET', query(filters), 'a', undefined, 400);
        }
        await request('GET', `${url}/find-by/hidden/x`, 'a', undefined, 400);
        await request('GET', `${url}/find-by/$where/x`, 'a', undefined, 400);
    });

    it('emits events for publication, archiving, imports and bulk deletion', async () => {
        const input = {identifier: 'audited', label: 'Audited', collection: 'audited', fields: config};
        const entity = await request('POST', path, 'admin', input);
        const url = path + '/global/audited/records';
        for (const [action, before, after] of [['publish', 'draft', 'published'], ['archive', 'published', 'archived'], ['publish', 'archived', 'published']]) {
            const events = await captureEvents(async () => {
                await request('POST', `${path}/${entity._id}/${action}`, 'admin', {});
                await request('POST', `${path}/${entity._id}/${action}`, 'admin', {});
            });
            assert.deepEqual(events.map(event => [event.action, event.entity, event.preItem.status, event.postItem.status]),
                [['updated', 'DynamicEntity', before, after]]);
        }
        const imported = await captureEvents(() => request('POST', url + '/import', 'create', [{label: 'One'}, {}, {label: 'Two'}]));
        assert.deepEqual(imported.map(event => [event.action, event.entity, event.postItem.label]),
            [['created', 'DynamicEntityRecord', 'One'], ['created', 'DynamicEntityRecord', 'Two']]);
        assert(imported.every(event => event.postItem._id && event.user.id === 'test-user'));
        const deleted = await captureEvents(async () => {
            await request('DELETE', url + '/all', 'bulkDelete');
            await request('DELETE', url + '/all', 'bulkDelete');
        });
        assert.deepEqual(deleted.map(event => [event.action, event.entity, event.detail]), [
            ['deletedAll', 'DynamicEntityRecord', 'User test-user deleted all DynamicEntityRecord in global/audited (2).'],
        ]);
    });

    it('removes generated files after bulk deletion and expiration', async () => {
        const {url} = await publish('files', config);
        const files = mongoose.connection.db.collection('DynamicEntityFile.files');
        const chunks = mongoose.connection.db.collection('DynamicEntityFile.chunks');
        const fileId = (file: {url: string}) => new mongoose.Types.ObjectId(file.url.split('/').pop());
        const report = await request('POST', url + '/import', 'create', [{label: 'One'}]);
        const exported = await request('GET', url + '/export', 'a');
        const other = await request('GET', url + '/export', 'b');
        await request('GET', exported.url, 'a');
        await request('DELETE', url + '/all', 'bulkDelete');
        await request('GET', exported.url, 'a', undefined, 404);
        await request('GET', report.url, 'create', undefined, 404);
        assert.equal(await chunks.countDocuments({files_id: {$in: [fileId(exported), fileId(report)]}}), 0);
        await request('GET', other.url, 'b');

        await files.updateOne({_id: fileId(other)}, {$set: {uploadDate: new Date(Date.now() - 25 * 60 * 60 * 1000)}});
        await request('GET', other.url, 'b', undefined, 404);
        const recent = await request('GET', url + '/export', 'a');
        assert.equal(await files.countDocuments({_id: fileId(other)}), 0);
        await request('GET', recent.url, 'a');
    });

    it('allows correcting a saved default that never applied', async () => {
        const fields = [{name: 'amount', label: 'Amount', type: 'number', default: '5'}];
        const {entity, url} = await publish('defaults', fields);
        await request('POST', url, 'a', {amount: 1});
        await mongoose.connection.db.collection('DynamicEntity').updateOne(
            {_id: new mongoose.Types.ObjectId(entity._id)}, {$set: {'fields.0.default': 'abc'}},
        );
        const save = (value: unknown, status = 200) => request('PUT', path + '/' + entity._id, 'admin',
            {identifier: 'defaults', label: 'defaults', collection: 'defaults', fields: [{...fields[0], default: value}]}, status);
        await save('abc', 422);
        await save('7', 409);
        await save(undefined);
    });

    it('explains rejected import files and accepts JSON with a BOM', async () => {
        const {url} = await publish('uploads', config);
        const send = async (content: string, status: number, field = 'filename="data.json"') => {
            const response = await server.inject({
                method: 'POST', url: url + '/import',
                headers: {authorization: 'create', 'content-type': 'multipart/form-data; boundary=upload'},
                payload: field ? `--upload\r\nContent-Disposition: form-data; name="file"; ${field}\r\n` +
                    `Content-Type: application/json\r\n\r\n${content}\r\n--upload--\r\n` : '--upload--\r\n',
            });
            assert.equal(response.statusCode, status, response.body);
            return response.json();
        };
        assert.equal((await send('\uFEFF[{"label":"One"}]', 200)).successCount, 1);
        assert.equal((await send('x'.repeat(10 * 1024 * 1024 + 1), 400)).message, 'El archivo supera el máximo de 10 MB');
        const content = '[{"label":"Two"}]';
        DraxConfig.set(CommonConfig.MaxUploadSize, content.length);
        try {
            assert.equal((await send(content, 200)).successCount, 1);
            await send(content + ' ', 400);
            DraxConfig.set(CommonConfig.MaxUploadSize, 1.5 * 1024 * 1024);
            assert.equal((await send('x'.repeat(2 * 1024 * 1024), 400)).message, 'El archivo supera el máximo de 1.5 MB');
        } finally {
            DraxConfig.set(CommonConfig.MaxUploadSize, undefined);
        }
        assert.equal((await send('', 400, '')).message, 'Import file is required');
    });

    async function importCsv(content: string, query = '', url = records, status = 200) {
        const boundary = 'dynamic-test-attachment';
        const upload = await server.inject({
            method: 'POST',
            url: url + '/import?format=CSV' + query,
            headers: {authorization: 'create', 'content-type': `multipart/form-data; boundary=${boundary}`},
            payload: `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="orders.csv"\r\n` +
                `Content-Type: text/csv\r\n\r\n${content}\r\n--${boundary}--\r\n`,
        });
        assert.equal(upload.statusCode, status, upload.body);
        return upload.json();
    }

    it('detects comma-separated columns, excludes system fields and preserves quoted data', async () => {
        const result = await importCsv('\uFEFF"label", amount ,tenant\r\n"North, South; East",7,ignored');
        assert.equal(result.separator, ',');
        assert.deepEqual(result.headers, ['label', 'amount', 'tenant']);
        assert.equal(result.totalHeaders, 3);
        assert.equal(result.identifiedHeaders, 2);
        assert.equal(result.successCount, 1);
        assert.match((await request('GET', result.url + '?encoding=json', 'create')).content, /row,status,error/);
        const order = (await request('GET', records + '/all')).find(item => item.label === 'North, South; East');
        assert.equal(order.amount, 7);
    });

    it('maps CSV headers to their original field paths and rejects conflicting columns before insertion', async () => {
        const entity = await request('POST', path, 'admin', {
            identifier: 'survey', label: 'Survey', collection: 'survey', strictImportHeaders: false,
            fields: [
                {name: 'opcion', label: 'Option', type: 'string'},
                {name: 'antigüedad', label: 'Years', type: 'number'},
                {name: 'datos', label: 'Data', type: 'object', fields: [
                    {name: 'aeiou', label: 'Vowels', type: 'string'},
                    {name: 'opción', label: 'Choice', type: 'string'},
                ]},
            ],
        });
        await request('POST', path + '/' + entity._id + '/publish', 'admin', {});
        assert.equal(entity.strictImportHeaders, false);
        const url = path + '/global/survey/records';
        const conflict = await importCsv('opcion;Opción\nA;B', '', url, 400);
        assert.match(conflict.message, /«opcion» y «Opción» apuntan al mismo campo «opcion»/);
        const overlap = await importCsv('DATOS;datos.opcion\n{};B', '', url, 400);
        assert.match(overlap.message, /superpuestos/);
        assert.deepEqual(await request('GET', url + '/all'), []);

        const headers = ['OPCIÓN', 'Antiguedad', 'DÁTOS.ÁÉÍÓÚ', 'Datos.opcion'];
        const result = await importCsv(headers.join(';') + '\nSí;7;Éxito;Otra', '', url);
        assert.deepEqual(result.headers, headers);
        assert.deepEqual(result.unknownHeaders, []);
        assert.equal(result.identifiedHeaders, 4);
        assert.equal(result.successCount, 1);
        const [row] = await request('GET', url + '/all');
        assert.equal(row.opcion, 'Sí');
        assert.equal(row.antigüedad, 7);
        assert.deepEqual(row.datos, {aeiou: 'Éxito', opción: 'Otra'});

        for (const header of ['opción', 'OPCION', 'Opcion', 'opcio\u0301n']) {
            assert.equal((await importCsv(header + '\nValor', '', url)).successCount, 1);
        }
    });

    it('matches only top-level JSON keys and reports conflicts per record', async () => {
        const entity = await request('POST', path, 'admin', {
            identifier: 'answers', label: 'Answers', collection: 'answers', strictImportHeaders: false,
            fields: [
                {name: 'opcion', label: 'Option', type: 'string'},
                {name: 'antigüedad', label: 'Years', type: 'number'},
                {name: 'datos', label: 'Data', type: 'object', fields: [
                    {name: 'opción', label: 'Choice', type: 'string'},
                ]},
            ],
        });
        await request('POST', path + '/' + entity._id + '/publish', 'admin', {});
        const url = path + '/global/answers/records';
        const result = await request('POST', url + '/import', 'create', [
            {OPCIÓN: 'Sí', antiguedad: 0, DÁTOS: {opción: 'Éxito'}},
            {opcion: 'A', Opción: 'B'},
            {Opcion: 'Otra', ANTIGÜEDAD: 5},
            {datos: {opcion: 'Nested mismatch'}},
            {desconocida: 'Unknown'},
        ]);
        assert.equal(result.successCount, 2);
        assert.equal(result.errorCount, 3);
        const report = await request('GET', result.url, 'create');
        assert.deepEqual(report.map(item => item.status), ['success', 'error', 'success', 'error', 'error']);
        assert.match(report[1].error, /Las claves «opcion» y «Opción» apuntan al mismo campo «opcion»/);
        const rows = await request('GET', url + '/all');
        assert.equal(rows.length, 2);
        const first = rows.find(row => row.opcion === 'Sí');
        assert.equal(first.antigüedad, 0);
        assert.deepEqual(first.datos, {opción: 'Éxito'});
        assert.equal(rows.find(row => row.opcion === 'Otra').antigüedad, 5);
    });

    it('applies strictImportHeaders to CSV and JSON and allows changing it after publication', async () => {
        const input = {
            identifier: 'strict', label: 'Strict', collection: 'strict',
            fields: [{name: 'opción', label: 'Choice', type: 'string', required: true}],
        };
        await request('POST', path, 'admin', {...input, strictImportHeaders: 'false'}, 422);
        const entity = await request('POST', path, 'admin', input);
        assert.equal(entity.strictImportHeaders, true);
        const definitionUrl = path + '/' + entity._id;
        const url = path + '/global/strict/records';
        const published = await request('POST', definitionUrl + '/publish', 'admin', {});
        assert.equal(published.strictImportHeaders, true);
        // Existing definitions may predate the import setting.
        await mongoose.connection.db.collection('DynamicEntity').updateOne(
            {_id: new mongoose.Types.ObjectId(entity._id)}, {$unset: {strictImportHeaders: 1}},
        );
        assert.equal((await request('GET', definitionUrl, 'admin')).strictImportHeaders, true);
        const csv = await importCsv('OPCIÓN\nRejected', '', url);
        assert.deepEqual(csv.unknownHeaders, ['OPCIÓN']);
        assert.equal(csv.successCount, 0);
        assert.equal((await importCsv('opción\nCSV', '', url)).successCount, 1);
        const json = await request('POST', url + '/import', 'create', [{opcion: 'Rejected'}, {opción: 'JSON'}]);
        assert.equal(json.successCount, 1);
        assert.equal(json.errorCount, 1);
        assert.deepEqual((await request('GET', url + '/all')).map(row => row.opción).sort(), ['CSV', 'JSON']);

        await request('PUT', definitionUrl, 'admin', {...input, strictImportHeaders: false});
        assert.equal((await request('GET', definitionUrl, 'admin')).strictImportHeaders, false);
        assert.equal((await importCsv('OPCION\nFlexible', '', url)).successCount, 1);
        assert.equal((await request('POST', url + '/import', 'create', [{Opcion: 'Flexible'}])).successCount, 1);
    });

    it('requires exact CSV headers when multiple entity fields normalize to the same name', async () => {
        const entity = await request('POST', path, 'admin', {
            identifier: 'variants', label: 'Variants', collection: 'variants', strictImportHeaders: false,
            fields: [
                {name: 'opcion', label: 'First', type: 'string'},
                {name: 'opción', label: 'Second', type: 'string'},
            ],
        });
        await request('POST', path + '/' + entity._id + '/publish', 'admin', {});
        const url = path + '/global/variants/records';
        assert.match((await importCsv('OPCION\nA', '', url, 400)).message, /varios campos/);
        assert.equal((await importCsv('opcion;opción\nA;B', '', url)).successCount, 1);
        const [row] = await request('GET', url + '/all');
        assert.equal(row.opcion, 'A');
        assert.equal(row.opción, 'B');
    });

    it('reports unknown columns without creating partially mapped records', async () => {
        const result = await importCsv('"am;ount",label\n5,Incomplete');
        assert.equal(result.separator, ',');
        assert.equal(result.totalHeaders, 2);
        assert.equal(result.identifiedHeaders, 1);
        assert.deepEqual(result.unknownHeaders, ['am;ount']);
        assert.equal(result.successCount, 0);
        assert.equal(result.errorCount, 1);
        assert.match((await request('GET', result.url + '?encoding=json', 'create')).content, /Encabezados desconocidos en el CSV/);
        assert.equal((await request('GET', records + '?search=Incomplete')).total, 0);

        const unmatched = await importCsv('labl;amunt');
        assert.equal(unmatched.identifiedHeaders, 0);
        assert.equal(unmatched.message, 'Encabezados desconocidos en el CSV');
    });

    it('reports column counts and field validation errors in Spanish for CSV rows', async () => {
        const result = await importCsv('label;amount\nMissing\nExtra;4;5\nInvalid;bad\n;3');
        assert.equal(result.errorCount, 4);
        const report = await request('GET', result.url + '?encoding=json', 'create');
        assert.match(report.content, /La fila tiene 1 y el encabezado tiene 2/);
        assert.match(report.content, /La fila tiene 3 y el encabezado tiene 2/);
        assert.match(report.content, /amount: .*número/);
        assert.match(report.content, /label: Campo obligatorio/);
    });

    it('supports a single header and explicit custom separators', async () => {
        const single = await importCsv('label\nOne, two');
        assert.equal(single.separator, null);
        assert.equal(single.totalHeaders, 1);
        assert.equal(single.identifiedHeaders, 1);
        assert.equal(single.successCount, 1);
        const custom = await importCsv('label|amount\nCustom|2', '&separator=%7C');
        assert.equal(custom.separator, '|');
        assert.equal(custom.successCount, 1);
    });

    it('isolates null-tenant records and files in a previously published shared collection', async () => {
        await mongoose.connection.db.command({collMod: 'dynamic_global_orders', validator: {$jsonSchema: {
            bsonType: 'object', required: ['tenant'], properties: {tenant: {bsonType: 'objectId'}},
            description: 'DynamicEntity:' + definitionId,
        }}});
        const item = await request('POST', records, 'noTenant', {label: 'Without tenant'});
        assert.equal(item.tenant, null);
        assert.equal((await request('GET', records + '/all', 'noTenant')).length, 1);
        await request('GET', records + '/' + item._id, 'a', undefined, 404);
        await request('GET', records + '/' + recordA, 'noTenant', undefined, 404);
        await request('PATCH', records + '/' + recordA, 'noTenant', {label: 'Rejected'}, 404);
        const exported = await request('GET', records + '/export', 'noTenant');
        assert.equal(exported.rowCount, 1);
        await request('GET', exported.url, 'a', undefined, 404);
        assert.equal((await request('GET', exported.url, 'noTenant'))[0].tenant, null);
        const report = await request('POST', records + '/import', 'noTenant', [{label: 'Imported without tenant'}]);
        assert.equal(report.successCount, 1);
        assert.equal((await request('GET', records, 'noTenant')).total, 2);
    });

    it('scopes definitions and record access to the assigned tenant', async () => {
        const options = await request('GET', path + '/tenants', 'tenantManager');
        assert.deepEqual(options.map(option => option.name).sort(), ['Tenant A', 'Tenant B']);
        await request('GET', path + '/tenants', 'admin', undefined, 403);
        await request('GET', path + '/tenants', 'adminA', undefined, 403);
        const owned = {...definition, identifier: 'tenant-orders', label: 'Tenant orders', collection: 'tenant_orders'};
        const ownedRecords = path + '/tenant-a/tenant-orders/records';
        await request('POST', path, 'admin', {...owned, tenant: tenantA.toHexString()}, 403);
        const invalid = await request('POST', path, 'tenantManager', {...owned, tenant: String(new mongoose.Types.ObjectId())}, 422);
        assert.deepEqual(invalid.inputErrors, [{field: 'tenant', reason: 'validation.dynamic_tenant'}]);
        const assigned = await request('POST', path, 'tenantManager', {...owned, tenant: tenantA.toHexString()});
        const automatic = await request('POST', path, 'adminA', {
            ...owned, identifier: 'automatic-orders', label: 'Automatic orders', collection: 'automatic_orders',
            tenant: tenantB.toHexString(),
        });
        assert.equal(assigned.tenant, tenantA.toHexString());
        assert.equal(automatic.tenant, tenantA.toHexString());
        const adminList = (await request('GET', path, 'adminA')).items;
        assert.deepEqual(adminList.map(item => item._id).sort(), [assigned._id, automatic._id].sort());
        assert.deepEqual(adminList[0].tenantDetails, {name: 'Tenant A'});
        assert.equal((await request('GET', path, 'adminB')).total, 0);
        assert((await request('GET', path, 'tenantManager')).items.some(item => item._id === definitionId));
        assert.deepEqual((await request('GET', path + '/ids/' + [assigned._id, definitionId].join(','), 'adminA'))
            .map(item => item._id), [assigned._id]);
        await request('GET', path + '/ids/' + assigned._id, 'adminB', undefined, 404);
        await request('GET', path + '/' + assigned._id, 'adminB', undefined, 401);
        await request('GET', path + '/' + definitionId, 'adminA', undefined, 404);
        await request('DELETE', path + '/' + assigned._id, 'adminB', undefined, 401);
        await request('POST', path + '/' + assigned._id + '/publish', 'adminB', {}, 401);
        await request('PUT', path + '/' + assigned._id, 'adminA', {...owned, tenant: tenantB.toHexString()}, 403);
        await request('PUT', path + '/' + assigned._id, 'admin', {...owned, tenant: null}, 403);
        const updated = await request('PUT', path + '/' + assigned._id, 'adminA', owned);
        assert.equal(updated.tenant, tenantA.toHexString());
        await request('POST', path + '/' + assigned._id + '/publish', 'adminA', {});
        assert((await request('GET', path + '/catalog', 'b')).some(item => item.identifier === 'orders'));
        assert(!(await request('GET', path + '/catalog', 'b')).some(item => item.identifier === owned.identifier));
        assert((await request('GET', path + '/catalog', 'a')).some(item => item.identifier === owned.identifier));
        await request('GET', path + '/tenant-a/tenant-orders/metadata', 'b', undefined, 404);
        await request('GET', path + '/tenant-a/tenant-orders/metadata', 'a');
        await request('POST', ownedRecords, 'b', {label: 'Rejected'}, 404);
        await request('POST', ownedRecords, 'a', {label: 'Allowed'});
        const exported = await request('GET', ownedRecords + '/export', 'a');
        await request('GET', exported.url, 'b', undefined, 404);
        await request('POST', path + '/' + assigned._id + '/archive', 'adminB', {}, 401);
        await request('GET', ownedRecords, 'noTenant', undefined, 404);
        const moved = await request('PUT', path + '/' + assigned._id, 'tenantManager', {...owned, tenant: tenantB.toHexString()});
        assert.equal(moved.tenant, tenantB.toHexString());
        await request('GET', ownedRecords, 'a', undefined, 404);
        assert.equal((await request('GET', path + '/tenant-b/tenant-orders/records', 'b')).total, 0);
        const shared = await request('PUT', path + '/' + assigned._id, 'tenantManager', {...owned, tenant: null});
        assert.equal(shared.tenant, null);
        const sharedRecords = path + '/global/tenant-orders/records';
        assert.equal((await request('GET', sharedRecords, 'a')).total, 1);
        assert.equal((await request('GET', sharedRecords, 'noTenant')).total, 0);
        assert.equal(shared.collection, 'dynamic_tenant_a_tenant_orders');
        await request('POST', path + '/' + assigned._id + '/archive', 'tenantManager', {});
    });

    it('enforces unique identifiers and labels within each tenant scope', async () => {
        const inputs = {...definition, identifier: 'libros', label: 'Libros', collection: 'libros'};
        const [a, b, global] = await Promise.all([
            request('POST', path, 'adminA', inputs),
            request('POST', path, 'adminB', inputs),
            request('POST', path, 'admin', inputs),
        ]);
        assert.deepEqual([a.tenantSlug, b.tenantSlug, global.tenantSlug], ['tenant-a', 'tenant-b', 'global']);
        assert.deepEqual([a.collection, b.collection, global.collection], [
            'dynamic_tenant_a_libros', 'dynamic_tenant_b_libros', 'dynamic_global_libros',
        ]);
        const conflict = await request('POST', path, 'adminA', {...inputs, label: 'Otros libros', collection: 'otros_libros'}, 422);
        assert.deepEqual(conflict.inputErrors, [{field: 'identifier', reason: 'validation.unique'}]);
        const otherBooks = {...inputs, identifier: 'otros-libros', label: 'Otros libros', collection: 'otros_libros'};
        for (const admin of ['adminA', 'admin']) {
            const duplicateLabel = await request('POST', path, admin, {...otherBooks, label: inputs.label}, 422);
            assert.deepEqual(duplicateLabel.inputErrors, [{field: 'label', reason: 'validation.unique'}]);
        }
        const draft = await request('POST', path, 'adminA', otherBooks);
        const duplicateEdit = await request('PUT', path + '/' + draft._id, 'adminA', {...otherBooks, label: inputs.label}, 422);
        assert.deepEqual(duplicateEdit.inputErrors, [{field: 'label', reason: 'validation.unique'}]);
        await Promise.all([a, b, global].map(item => request('POST', path + '/' + item._id + '/publish', 'admin', {})));
        const aRecords = path + '/tenant-a/libros/records';
        const bRecords = path + '/tenant-b/libros/records';
        await request('POST', aRecords, 'a', {label: 'A book'});
        await request('POST', bRecords, 'b', {label: 'B book'});
        await request('GET', aRecords, 'b', undefined, 404);
        await request('GET', bRecords, 'a', undefined, 404);
        assert.equal((await request('GET', aRecords, 'a')).items[0].label, 'A book');
        assert.equal((await request('GET', bRecords, 'b')).items[0].label, 'B book');
        const exported = await request('GET', aRecords + '/export', 'a');
        assert(exported.url.startsWith(aRecords + '/files/'));
        assert.deepEqual((await request('GET', path + '/catalog', 'a')).filter(item => item.identifier === 'libros')
            .map(item => item.tenantSlug).sort(), ['global', 'tenant-a']);
        const otherId = new mongoose.Types.ObjectId();
        await mongoose.connection.db.collection('tenants').insertOne({_id: otherId, name: 'Ténant-A'});
        const other = await request('POST', path, 'tenantManager', {...inputs, tenant: String(otherId)});
        assert(other.tenantSlug.startsWith('tenant-a-'));
        assert(other.collection !== a.collection);
    });

    it('enforces unique values across concurrent writes, updates and imports in each tenant', async () => {
        const uniqueInput = {
            identifier: 'unique-orders', label: 'Unique orders', collection: 'unique_orders',
            fields: [
                {name: 'code', label: 'Code', type: 'string', unique: true},
                {name: 'details', label: 'Details', type: 'object', fields: [
                    {name: 'number', label: 'Number', type: 'number', unique: true},
                ]},
            ],
        };
        const uniqueRecords = path + '/global/unique-orders/records';
        await request('POST', path, 'admin', {...uniqueInput, fields: [
            {name: 'codes', label: 'Codes', type: 'array.string', unique: true},
        ]}, 422);
        const draft = await request('POST', path, 'admin', uniqueInput);
        await request('POST', path + '/' + draft._id + '/publish', 'admin', {});
        await request('PUT', path + '/' + draft._id, 'admin', {...uniqueInput, fields: [
            {...uniqueInput.fields[0], unique: false}, uniqueInput.fields[1],
        ]}, 409);
        const concurrent = await Promise.all([1, 2].map(() => server.inject({
            method: 'POST', url: uniqueRecords, headers: {authorization: 'a'}, payload: {code: 'A'},
        })));
        assert.deepEqual(concurrent.map(response => response.statusCode).sort(), [200, 422]);
        assert.deepEqual(concurrent.find(response => response.statusCode === 422).json().inputErrors,
            [{field: 'code', reason: 'validation.dynamic_record_unique'}]);
        await request('POST', uniqueRecords, 'b', {code: 'A'});
        await request('POST', uniqueRecords, 'noTenant', {code: 'A'});
        await request('POST', uniqueRecords, 'noTenant', {code: 'A'}, 422);
        const first = await request('POST', uniqueRecords, 'a', {details: {number: 7}});
        await request('POST', uniqueRecords, 'a', {});
        await request('POST', uniqueRecords, 'a', {});
        const duplicate = await request('POST', uniqueRecords, 'a', {details: {number: 7}}, 422);
        assert.equal(duplicate.inputErrors[0].field, 'details.number');
        await request('PATCH', uniqueRecords + '/' + first._id, 'a', {code: 'A'}, 422);
        await request('PUT', uniqueRecords + '/' + first._id, 'a', {code: 'A'}, 422);
        const report = await request('POST', uniqueRecords + '/import', 'a', [{code: 'A'}, {code: 'NEW'}]);
        assert.equal(report.successCount, 1);
        assert.match((await request('GET', report.url, 'a'))[0].error, /code: Duplicate value/);
        const boundary = 'dynamic-unique-csv';
        const upload = await server.inject({
            method: 'POST', url: uniqueRecords + '/import?format=CSV',
            headers: {authorization: 'a', 'content-type': `multipart/form-data; boundary=${boundary}`},
            payload: `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="orders.csv"\r\n` +
                `Content-Type: text/csv\r\n\r\ncode\nA\nCSV\r\n--${boundary}--\r\n`,
        });
        assert.equal(upload.statusCode, 200, upload.body);
        assert.equal(upload.json().successCount, 1);
        const csv = await request('GET', upload.json().url + '?encoding=json', 'a');
        assert.match(csv.content, /code: Valor duplicado/);
    });

    it('persists explicit null on optional fields and only applies defaults when omitted', async () => {
        const fields = [
            {name: 'title', label: 'Title', type: 'string', required: true},
            {name: 'author', label: 'Author', type: 'string', minLength: 1},
            {name: 'publicationDate', label: 'Date', type: 'date'},
            {name: 'price', label: 'Price', type: 'number', default: 10, unique: true},
            {name: 'tags', label: 'Tags', type: 'array.string'},
            {name: 'details', label: 'Details', type: 'object', fields: [{name: 'flag', label: 'Flag', type: 'boolean'}]},
        ];
        const draft = await request('POST', path, 'admin', {
            identifier: 'books', label: 'Books', collection: 'books', fields,
        });
        await request('POST', path + '/' + draft._id + '/publish', 'admin', {});
        const books = path + '/global/books/records';
        const payload = {title: 'Toko', author: null, publicationDate: null, price: null, tags: null, details: null};
        const book = await request('POST', books, 'a', payload);
        for (const key of ['author', 'publicationDate', 'price', 'tags', 'details']) assert.equal(book[key], null);
        await request('POST', books, 'a', payload);
        const defaulted = await request('POST', books, 'a', {title: 'Default price'});
        assert.equal(defaulted.price, 10);
        const withoutPrice = await request('PATCH', books + '/' + defaulted._id, 'a', {price: null, details: {flag: null}});
        assert.equal(withoutPrice.price, null);
        assert.equal(withoutPrice.details.flag, null);
        assert.equal((await request('PUT', books + '/' + book._id, 'a', {title: 'Updated', price: null})).price, null);
        await request('POST', books, 'a', {title: null}, 422);
        await request('PATCH', books + '/' + book._id, 'a', {title: null}, 422);
        const invalid = await request('POST', books, 'a', {title: 'Toko', author: ''}, 422);
        assert.equal(invalid.inputErrors[0].field, 'author');
        const report = await request('POST', books + '/import', 'a', [payload, {title: null}]);
        assert.equal(report.successCount, 1);
        assert.equal(report.errorCount, 1);
    });

    it('copies compatible legacy definitions once, preserving IDs and typed defaults', async () => {
        const legacy = await mongoose.connection.db.collection('DynamicForm').insertOne({
            identifier: 'legacy', fields: [{name: 'amount', type: 'number', default: '0'}],
        });
        const first = await migrateDynamicForms();
        assert.equal(first[0].status, 'copied');
        assert.equal((await migrateDynamicForms())[0].status, 'already-copied');
        const migrated = await request('GET', path + '/' + legacy.insertedId, 'admin');
        assert.equal(migrated.status, 'draft');
        assert.equal(migrated.fields[0].default, 0);
    });

    it('preserves accented letters and punctuation in record field names', async () => {
        const values = {'Dirección': 'Centro', 'Teléfono': '123', 'Güemes': 'A', '#_Código-(á)/:': 'B'};
        const fields = Object.keys(values).map(name => ({name, label: name, type: 'string'}));
        const draft = await request('POST', path, 'admin', {
            identifier: 'contacts', collection: 'contacts', label: 'Contacts', fields,
        });
        await request('POST', path + '/' + draft._id + '/publish', 'admin', {});
        const url = path + '/global/contacts/records';
        const created = await request('POST', url, 'a', values);
        const saved = await request('GET', url + '/' + created._id);
        for (const [name, value] of Object.entries(values)) assert.equal(saved[name], value);
    });

    it('rejects reserved keys and invalid field names', async () => {
        const fields = ['_id', '__v', '__proto__', 'tenant', 'a.b', '$key', '1name'].map(name => ({
            name, label: name, type: 'string',
        }));
        const result = await request('POST', path, 'admin', {...definition, fields}, 422);
        assert.deepEqual(result.inputErrors, fields.map((_, index) => ({
            field: `fields.${index}.name`, reason: 'validation.dynamic_field_name',
        })));
    });
});
