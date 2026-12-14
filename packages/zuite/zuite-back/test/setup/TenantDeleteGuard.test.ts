import {mkdtempSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import Fastify from "fastify";
import {afterAll, expect, it} from "vitest";
import {COMMON, CommonConfig, DraxConfig} from "@drax/common-back";
import {
    identityResolvers, Rbac, RoleServiceFactory, TenantPermissions,
    TenantRoutes, TenantServiceFactory, UserServiceFactory
} from "@drax/identity-back";
import {projectTenantDeleteGuard} from "../../src/setup/data/policies/TenantDeleteGuard.js";

const app = Fastify({ajv: {customOptions: {validateSchema: false}}});
const directory = mkdtempSync(join(tmpdir(), 'drax-tenant-delete-'));

afterAll(async () => {
    await app.close();
    rmSync(directory, {recursive: true, force: true});
});

it('blocks deletion of tenants with users through REST and GraphQL', async () => {
    DraxConfig.set(CommonConfig.DbEngine, COMMON.DB_ENGINES.SQLITE);
    DraxConfig.set(CommonConfig.SqliteDbFile, join(directory, 'identity.sqlite'));
    const tenants = TenantServiceFactory();
    tenants.setDeleteGuard(projectTenantDeleteGuard);

    const role = await RoleServiceFactory().create({
        name: 'Tenant Admin', permissions: [TenantPermissions.Delete], readonly: false
    });
    const rbac = new Rbac({id: 'admin', username: 'admin', roleId: role._id.toString()}, role);
    app.addHook('onRequest', async request => { request.rbac = rbac });
    await app.register(TenantRoutes);

    const deleteRest = (id: string) => app.inject({method: 'DELETE', url: `/api/tenants/${id}`});
    const mutation = identityResolvers.Mutation as {
        deleteTenant: (parent: null, args: {id: string}, context: {rbac: Rbac}) => Promise<boolean>
    };
    const deleteGraphql = (id: string) => mutation.deleteTenant(null, {id}, {rbac});

    const linked = await tenants.create({name: 'Tenant with users'});
    const linkedId = linked._id.toString();
    await UserServiceFactory().create({
        name: 'Tenant Member',
        username: 'tenant-member',
        email: 'tenant-member@example.test',
        phone: '',
        active: false,
        password: 'Tenant-Member-42!',
        role: role._id.toString(),
        tenant: linkedId
    });

    const message = 'Cannot delete the tenant while it has associated users';
    const restBlocked = await deleteRest(linkedId);
    expect(restBlocked.statusCode).toBe(400);
    expect(restBlocked.json()).toMatchObject({message, i18nMessage: message});
    await expect(deleteGraphql(linkedId)).rejects.toThrow(message);
    expect(await tenants.findById(linkedId)).toBeTruthy();

    const emptyRest = await tenants.create({name: 'Empty REST tenant'});
    const emptyRestId = emptyRest._id.toString();
    const restDeleted = await deleteRest(emptyRestId);
    expect(restDeleted.statusCode).toBe(200);
    expect(restDeleted.json().deleted).toBe(true);
    expect(await tenants.findById(emptyRestId)).toBeFalsy();

    const emptyGraphql = await tenants.create({name: 'Empty GraphQL tenant'});
    const emptyGraphqlId = emptyGraphql._id.toString();
    await expect(deleteGraphql(emptyGraphqlId)).resolves.toBe(true);
    expect(await tenants.findById(emptyGraphqlId)).toBeFalsy();
});
