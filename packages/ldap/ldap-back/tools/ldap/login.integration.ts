import {UserRoutes, UserServiceFactory, RoleServiceFactory, jwtMiddleware, rbacMiddleware, IdentityConfig,
    UserModel, identityResolvers, identityTypeDefs} from '@drax/identity-back';
import {createSchema, createYoga} from 'graphql-yoga';
import {mergeResolvers, mergeTypeDefs} from '@graphql-tools/merge';
import {ldapResolvers, ldapTypeDefs, SetupLdap} from '@drax/ldap-back';
import LdapServiceFactory from '../../src/factory/LdapServiceFactory.js';
import LdapRoutes from '../../src/routes/LdapRoutes.js';
import {afterAll, beforeAll, describe, expect, it, vi} from 'vitest';
import Fastify, {type FastifyInstance} from 'fastify';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {CommonConfig, DraxConfig, mongoose, commonResolvers, commonTypeDefs} from '@drax/common-back';
import {MongoMemoryServer} from 'mongodb-memory-server';
import sqlite from 'better-sqlite3';

describe(`Real LDAP login with ${process.env.LDAP_TEST_DB_ENGINE}`, () => {
    let app: FastifyInstance;
    let base: string;
    let mongo: MongoMemoryServer;
    let db: ReturnType<typeof sqlite>;
    let directory: string;
    let roleId: string;
    let defaultRoleId: string;
    const engine = process.env.LDAP_TEST_DB_ENGINE;
    const request = async (path: string, body: unknown) => {
        const response = await fetch(`${base}${path}`, {method: 'POST',
            headers: {'content-type': 'application/json'}, body: JSON.stringify(body)});
        return {status: response.status, body: await response.json()};
    };
    const login = (username = 'ldap.user', password = 'Directory-Test-Only-42!', rememberMe = false) =>
        request('/api/auth/login', {username, password, rememberMe});
    const raw = async (username = 'ldap.user'): Promise<any> => engine === 'mongo'
        ? UserModel.collection.findOne({username}) : db.prepare('SELECT * FROM users WHERE username = ?').get(username);
    const resetTransport = () => {
        DraxConfig.set('DRAX_LDAP_URL', process.env.LDAP_TEST_URL);
        DraxConfig.set('DRAX_LDAP_STARTTLS', 'false');
    };

    beforeAll(async () => {
        if (!process.env.LDAP_TEST_URL || !process.env.LDAP_TEST_TLS_URL || !['mongo', 'sqlite'].includes(engine)) {
            throw new Error('Run npm run testLdapIntegration to provision the isolated LDAP fixture');
        }
        vi.spyOn(console, 'error').mockImplementation(() => {});
        directory = mkdtempSync(join(tmpdir(), 'drax-ldap-real-'));
        const file = join(directory, 'identity.sqlite');
        DraxConfig.set(CommonConfig.DbEngine, engine);
        DraxConfig.set(CommonConfig.SqliteDbFile, file);
        DraxConfig.set(IdentityConfig.JwtSecret, 'ldap-integration-signing-key');
        DraxConfig.set(IdentityConfig.JwtExpiration, '1h');
        DraxConfig.set(IdentityConfig.RememberMeEnabled, 'true');
        if (engine === 'mongo') {
            mongo = await MongoMemoryServer.create();
            await mongoose.connect(mongo.getUri(), {dbName: 'drax-ldap-integration'});
        }
        roleId = (await RoleServiceFactory().create({name: 'Implementaciones', permissions: []}))._id.toString();
        defaultRoleId = (await RoleServiceFactory().create({name: 'Desarrollo', permissions: []}))._id.toString();
        UserServiceFactory();
        if (engine === 'mongo') await UserModel.init();
        else db = new sqlite(file);
        DraxConfig.set('DRAX_LDAP_ENABLED', 'true');
        DraxConfig.set('DRAX_LDAP_USERS_DN', 'ou=people,dc=example,dc=test');
        DraxConfig.set('DRAX_LDAP_GROUPS_DN', 'ou=group,dc=example,dc=test');
        resetTransport();
        await SetupLdap();
        app = Fastify({logger: false, ajv: {customOptions: {validateSchema: false}}});
        app.addHook('onRequest', jwtMiddleware);
        app.addHook('onRequest', rbacMiddleware);
        app.register(UserRoutes);
        app.register(LdapRoutes);
        const yoga = createYoga({schema: createSchema({
            typeDefs: mergeTypeDefs([commonTypeDefs, identityTypeDefs, ldapTypeDefs]),
            resolvers: mergeResolvers([commonResolvers, identityResolvers, ldapResolvers])
        })});
        app.post('/graphql', async (req, reply) => {
            const response = await yoga.handleNodeRequestAndResponse(req, reply, {req});
            response.headers.forEach((value, name) => reply.header(name, value));
            return reply.code(response.status).send(response.body);
        });
        base = await app.listen({port: 0, host: '127.0.0.1'});
    });
    afterAll(async () => {
        await app?.close();
        db?.close();
        if (mongo) { await mongoose.disconnect(); await mongo.stop(); }
        if (directory) rmSync(directory, {recursive: true, force: true});
        vi.restoreAllMocks();
    });

    it('reads the authenticated identity and its primary group from the real directory', async () => {
        expect(await LdapServiceFactory().authenticate('ldap.user', 'Directory-Test-Only-42!')).toMatchObject({
            username: 'ldap.user', email: 'ldap.user@example.test', initialRoleName: 'Implementaciones'
        });
    });

    it('binds, provisions, issues a usable JWT and refreshes without persisting a directory password', async () => {
        const result = await login('ldap.user', 'Directory-Test-Only-42!', true);
        expect(result.status).toBe(200);
        const user = await raw();
        expect(user.origin).toBe('LDAP');
        expect(user.authProvider).toBe('LDAP');
        expect(user.password == null).toBe(true);
        expect(user.role.toString()).toBe(roleId);
        expect(user.authSubject).toBe('cn=ldap.user,ou=people,dc=example,dc=test');
        const response = await fetch(`${base}/api/auth/me`, {headers: {authorization: `Bearer ${result.body.accessToken}`}});
        expect(response.status).toBe(200);
        expect((await response.json()).username).toBe('ldap.user');
        expect((await request('/api/auth/refresh', {refreshToken: result.body.refreshToken})).status).toBe(200);
        expect((await login('LDAP.USER')).status).toBe(200);
        expect((await raw())._id.toString()).toBe(user._id.toString());
    });

    it('logs in with the dedicated REST endpoint and the Identity and LDAP GraphQL mutations', async () => {
        const input = {username: 'ldap.user', password: 'Directory-Test-Only-42!'};
        const rest = await request('/api/ldap/login', {...input, rememberMe: true});
        expect(rest.status).toBe(200);
        expect(rest.body).toMatchObject({accessToken: expect.any(String), refreshToken: expect.any(String)});
        for (const operation of ['auth', 'ldapLogin']) {
            const query = `mutation Login($input: AuthInput!) { ${operation}(input: $input) { accessToken } }`;
            const result = await request('/graphql', {query, variables: {input}});
            expect(result.body).toEqual({data: {[operation]: {accessToken: expect.any(String)}}});
        }
    });

    it('keeps the Identity login available to local users with LDAP enabled', async () => {
        const password = 'Local-Password-42!';
        await UserServiceFactory().create({name: 'Local Test', username: 'localtest',
            email: 'local@example.test', password, role: roleId, active: true, phone: ''});
        expect((await login('localtest', password)).status).toBe(200);
        expect((await request('/api/ldap/login', {username: 'localtest', password})).status).toBe(401);
    });

    it('preserves the local account when OpenLDAP authenticates the same username', async () => {
        const username = 'namecollision';
        const localPassword = 'Local-Password-42!';
        const directoryPassword = 'Directory-Test-Only-42!';
        const local = await UserServiceFactory().create({name: 'Local Test', username,
            email: 'local-name-collision@example.test', password: localPassword,
            role: defaultRoleId, active: true, phone: ''});
        const before = await raw(username);
        expect(await LdapServiceFactory().authenticate(username, directoryPassword)).toMatchObject({username});

        expect((await login(username, localPassword)).status).toBe(200);
        expect((await login(username, directoryPassword)).status).toBe(401);
        expect((await login(username.toUpperCase(), directoryPassword)).status).toBe(401);
        expect((await request('/api/ldap/login', {username, password: directoryPassword})).status).toBe(401);

        expect(await raw(username)).toEqual(before);
        expect((await raw(username))._id.toString()).toBe(local._id.toString());
    });

    it('preserves the local account when an authenticated LDAP identity has the same email', async () => {
        const username = 'mail-collision';
        const directoryPassword = 'Directory-Test-Only-42!';
        const email = 'mail-collision@example.test';
        const localUsername = 'localmailowner';
        const localPassword = 'Local-Password-42!';
        await UserServiceFactory().create({name: 'Local Mail Owner', username: localUsername,
            email, password: localPassword, role: defaultRoleId, active: true, phone: ''});
        const before = await raw(localUsername);
        expect(await LdapServiceFactory().authenticate(username, directoryPassword)).toMatchObject({username, email});

        expect((await login(username, directoryPassword)).status).toBe(401);
        expect((await request('/api/ldap/login', {username, password: directoryPassword})).status).toBe(401);
        expect(await raw(username)).toBeFalsy();
        expect(await raw(localUsername)).toEqual(before);
        expect((await login(localUsername, localPassword)).status).toBe(200);
    });

    it('migrates preview LDAP users and rejects an incomplete binding', async () => {
        const dn = 'cn=legacy,ou=people,dc=example,dc=test';
        const id = new mongoose.Types.ObjectId();
        if (engine === 'mongo') {
            await UserModel.collection.insertMany([
                {_id: id, origin: 'LDAP', ldapDn: dn, username: 'legacy', email: 'legacy@example.test',
                    active: false, role: new mongoose.Types.ObjectId(defaultRoleId), password: 'preview-password'},
                {origin: 'LDAP', username: 'incomplete', email: 'incomplete@example.test', active: true,
                    role: new mongoose.Types.ObjectId(defaultRoleId), password: 'preview-password'}
            ]);
        } else {
            db.exec('ALTER TABLE users ADD COLUMN ldapDn TEXT');
            const insert = db.prepare('INSERT INTO users (_id, username, email, origin, ldapDn, active, role, password) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
            insert.run(id.toString(), 'legacy', 'legacy@example.test', 'LDAP', dn, 0, defaultRoleId, 'preview-password');
            insert.run('incomplete', 'incomplete', 'incomplete@example.test', 'LDAP', null, 1, defaultRoleId, 'preview-password');
        }
        await SetupLdap();
        await SetupLdap();
        const user = await raw('legacy');
        expect(user._id.toString()).toBe(id.toString());
        expect(user.role.toString()).toBe(defaultRoleId);
        expect(Boolean(user.active)).toBe(false);
        expect(user).toMatchObject({authProvider: 'LDAP', authSubject: dn});
        expect(user.ldapDn == null && user.password == null).toBe(true);
        expect((await raw('incomplete')).authProvider).toBe('LDAP');
        expect((await login('incomplete', 'preview-password')).status).toBe(401);
    });

    it('authenticates a username containing an escaped DN separator', async () => {
        expect((await login('alice,admin')).status).toBe(200);
        expect((await raw('alice,admin')).authSubject).toBe('cn=alice\\2Cadmin,ou=people,dc=example,dc=test');
    });

    it('provisions with Desarrollo when the directory has no matching primary group', async () => {
        expect((await login('no-group')).status).toBe(200);
        expect((await raw('no-group')).role.toString()).toBe(defaultRoleId);
    });

    it('does not provision with Desarrollo when the returned group has several names', async () => {
        const username = 'ambiguous-group';
        const password = 'Directory-Test-Only-42!';
        expect((await LdapServiceFactory().authenticate(username, password)).initialRoleName).toBeUndefined();
        expect((await request('/api/ldap/login', {username, password})).status).toBe(401);
        expect(await raw(username)).toBeFalsy();
    });

    it('rejects wrong credentials, missing users and filter injection', async () => {
        for (const [username, password] of [['ldap.user', 'wrong'], ['missing', 'wrong'],
            ['*)(cn=*)', 'Directory-Test-Only-42!']]) {
            expect((await login(username, password)).status).toBe(401);
        }
    });

    it('uses StartTLS with a trusted fixture CA and preserves the existing identity', async () => {
        DraxConfig.set('DRAX_LDAP_STARTTLS', 'true');
        expect((await login()).status).toBe(200);
        resetTransport();
    });

    it('uses LDAPS with certificate validation enabled', async () => {
        DraxConfig.set('DRAX_LDAP_URL', process.env.LDAP_TEST_TLS_URL);
        expect((await login()).status).toBe(200);
        resetTransport();
    });

    it('reports an unavailable directory without local fallback or upstream disclosure', async () => {
        DraxConfig.set('DRAX_LDAP_URL', 'ldap://127.0.0.1:1');
        const result = await login();
        expect(result.status).toBe(503);
        expect(result.body.message).toBe('error.ldapUnavailable');
        expect(JSON.stringify(result.body)).not.toContain('Directory-Test-Only');
        resetTransport();
    });

    it('keeps administrator-assigned roles and refuses locally disabled users', async () => {
        const user = await raw();
        const role = await RoleServiceFactory().create({name: 'Restricted', permissions: []});
        const profile = {name: user.name, username: user.username, email: user.email, phone: '',
            active: true, role: role._id.toString(), origin: 'Admin', authProvider: 'Other', authSubject: 'cn=attacker'};
        await UserServiceFactory().update(user._id.toString(), {...profile});
        expect((await login()).status).toBe(200);
        const updated = await raw();
        expect(updated._id.toString()).toBe(user._id.toString());
        expect(updated.role.toString()).toBe(role._id.toString());
        expect(updated.origin).toBe('LDAP');
        expect(updated.authSubject).toBe(user.authSubject);
        await UserServiceFactory().update(user._id.toString(), {...profile, active: false});
        expect((await login()).status).toBe(401);
    });
});
