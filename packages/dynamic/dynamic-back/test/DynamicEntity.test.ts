import assert from 'node:assert/strict';
import {after, before, describe, it} from 'node:test';
import Fastify from 'fastify';
import multipart from '@fastify/multipart';
import {mongoose} from '@drax/common-back';
import {Rbac} from '@drax/identity-back';
import {dynamicEntityManage, dynamicRecordPermissions} from '@drax/dynamic-share';
import {DynamicEntityRoutes, DynamicEntityRecordRoutes, migrateDynamicForms} from '../src/index.js';

const path = '/api/dynamic-entities';
const records = path + '/orders/records';
const tenantA = new mongoose.Types.ObjectId();
const tenantB = new mongoose.Types.ObjectId();
const config = [{name: 'label', label: 'Label', type: 'string', required: true, searchable: true, filterable: true},
    {name: 'amount', label: 'Amount', type: 'number', default: 0, sortable: true, filterable: true, groupable: true}];
const definition = {identifier: 'orders', label: 'Orders', collection: 'dynamic_orders', fields: config};
const permissions = Object.values(dynamicRecordPermissions);

describe('DynamicEntity with Fastify and MongoDB', () => {
    const server = Fastify();
    const sessions: Record<string, {permissions: string[]; tenantId?: string}> = {
        admin: {permissions: [dynamicEntityManage]},
        a: {permissions, tenantId: tenantA.toHexString()},
        b: {permissions, tenantId: tenantB.toHexString()},
        view: {permissions: [dynamicRecordPermissions.View], tenantId: tenantA.toHexString()},
        create: {permissions: [dynamicRecordPermissions.Create], tenantId: tenantA.toHexString()},
        noTenant: {permissions},
    };
    let definitionId: string;
    let recordA: string;
    let recordB: string;

    before(async () => {
        const uri = process.env.DYNAMIC_TEST_MONGO_URI;
        assert(uri, 'Set DYNAMIC_TEST_MONGO_URI to a local MongoDB server for integration tests');
        await mongoose.connect(uri, {dbName: `dynamic_test_${new mongoose.Types.ObjectId()}`});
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

    it('reserves its collection and recovers interrupted publication', async () => {
        await request('POST', path, 'a', definition, 403);
        await request('POST', path, 'admin', {...definition, fields: [...config, config[0]]}, 422);
        const invalid = await request('POST', path, 'admin', {...definition, collection: 'Orders-2026'}, 422);
        assert.deepEqual(invalid.inputErrors, [{field: 'collection', reason: 'validation.dynamic_collection'}]);
        const dto = await request('POST', path, 'admin', {...definition, collection: 'orders'});
        assert.equal(dto.collection, 'dynamic_orders');
        definitionId = dto._id;
        const duplicate = await request('POST', path, 'admin', {...definition, identifier: 'other-orders'}, 409);
        assert.deepEqual(duplicate.inputErrors, [{field: 'collection', reason: 'validation.unique'}]);
        await request('POST', path, 'admin', definition, 422);
        await request('GET', records, 'a', undefined, 404);
        await mongoose.connection.db.createCollection('dynamic_orders');
        await request('POST', path + '/' + definitionId + '/publish', 'admin', {}, 409);

        // Simulate a process stopping after creating and marking the collection.
        await mongoose.connection.db.collection('dynamic_orders').drop();
        await mongoose.connection.db.collection('DynamicEntity').updateOne(
            {_id: new mongoose.Types.ObjectId(definitionId)}, {$set: {provisioning: true}},
        );
        await mongoose.connection.db.createCollection('dynamic_orders', {validator: {$jsonSchema: {
            bsonType: 'object', required: ['tenant'], properties: {tenant: {bsonType: 'objectId'}},
            description: 'DynamicEntity:' + definitionId,
        }}});
        await request('POST', path + '/' + definitionId + '/publish', 'admin', {});
        const indexes = await mongoose.connection.db.collection('dynamic_orders').indexes();
        assert(indexes.some(index => index.key.tenant === 1));
        const meta = await request('GET', path + '/orders/metadata');
        assert.equal(meta.collection, undefined);
        assert.equal(meta.permissions.create, true);
    });

    it('enforces the tenant in reads, queries and writes and applies defaults only on create', async () => {
        await request('GET', records, 'noTenant', undefined, 403);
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
            ...definition, collection: 'orders', fields: [...config, extra],
        });
        assert.equal(edited.collection, 'dynamic_orders');
        const patched = await request('PATCH', records + '/' + recordA, 'a', {label: 'Located again'});
        assert.equal(patched.verified, undefined);
        await request('POST', path + '/' + definitionId + '/archive', 'admin', {});
        await request('GET', records, 'a', undefined, 404);
        await request('POST', path + '/' + definitionId + '/publish', 'admin', {});
        assert.equal((await request('GET', records + '/' + recordA)).amount, 15);
    });

    it('scopes export files and import reports to the entity, tenant and operation permission', async () => {
        const exported = await request('GET', records + '/export?format=CSV&headers=label,amount&headersTranslate=', 'view');
        assert.equal(exported.rowCount, 1);
        const csv = await request('GET', exported.url + '?encoding=json', 'view');
        assert.match(csv.content, /Located again;15/);
        await request('GET', exported.url, 'b', undefined, 404);
        await request('GET', exported.url, 'create', undefined, 404);

        const boundary = 'dynamic-test-attachment';
        const upload = await server.inject({
            method: 'POST',
            url: records + '/import?format=CSV',
            headers: {authorization: 'create', 'content-type': `multipart/form-data; boundary=${boundary}`},
            payload: `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="orders.csv"\r\n` +
                `Content-Type: text/csv\r\n\r\nlabel;amount\nCopied;3\nRejected;bad\r\n--${boundary}--\r\n`,
        });
        assert.equal(upload.statusCode, 200, upload.body);
        assert.equal(upload.json().successCount, 1);
        assert.equal(upload.json().errorCount, 1);

        const imported = await request('POST', records + '/import', 'create', [{label: 'Imported', tenant: tenantB}, {}]);
        assert.equal(imported.successCount, 1);
        assert.equal(imported.errorCount, 1);
        assert.equal((await request('GET', imported.url, 'create'))[1].status, 'error');
        await request('GET', imported.url, 'view', undefined, 404);
        await request('GET', imported.url, 'b', undefined, 404);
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
});
