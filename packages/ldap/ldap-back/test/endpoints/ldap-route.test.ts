import {UserRoutes, UserServiceFactory, RoleServiceFactory, jwtMiddleware, rbacMiddleware, IdentityConfig, AuthUtils,
    TenantPolicy, TenantServiceFactory, registerExternalAuthProvider} from '@drax/identity-back';
import LdapServiceFactory from '../../src/factory/LdapServiceFactory.js';
import LdapRoutes from '../../src/routes/LdapRoutes.js';
import {afterAll, beforeAll, beforeEach, describe, expect, it, vi} from 'vitest';
import Fastify, {type FastifyInstance} from 'fastify';
import sqlite from 'better-sqlite3';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {COMMON, CommonConfig, DraxConfig} from '@drax/common-back';
import {InvalidCredentialsError, NoSuchObjectError} from 'ldapts';

const ldap = vi.hoisted(() => ({compare: vi.fn(), bind: vi.fn(), search: vi.fn(), unbind: vi.fn()}));
vi.mock('ldapts', async original => ({...await original<typeof import('ldapts')>(),
    Client: vi.fn(function () { return ldap; })}));

describe('Native LDAP login (source routes, real Drax services and SQLite)', () => {
    let app: FastifyInstance;
    let db: ReturnType<typeof sqlite>;
    let directory: string;
    let roleId: string;
    let defaultRoleId: string;
    let otherRoleId: string;
    const config = {...DraxConfig.getAll()};
    const directoryEntry = {
        dn: 'cn=ldap.user,ou=people,dc=example,dc=test', cn: 'ldap.user', mail: 'ldap@example.test', gidNumber: '1000'
    };
    const login = (username = 'ldap.user', password = 'Directory-Password-42!', rememberMe = false) => app.inject({
        method: 'POST', url: '/api/auth/login', payload: {username, password, rememberMe}
    });
    const raw = (username = 'ldap.user'): any => db.prepare('SELECT * FROM users WHERE username = ?').get(username);

    beforeAll(async () => {
        directory = mkdtempSync(join(tmpdir(), 'drax-ldap-route-'));
        const file = join(directory, 'identity.sqlite');
        DraxConfig.set(CommonConfig.DbEngine, COMMON.DB_ENGINES.SQLITE);
        DraxConfig.set(CommonConfig.SqliteDbFile, file);
        DraxConfig.set(IdentityConfig.JwtSecret, 'ldap-tests-only-signing-secret');
        DraxConfig.set(IdentityConfig.JwtExpiration, '1h');
        DraxConfig.set(IdentityConfig.RefreshTokenTTLSeconds, '60');
        roleId = (await RoleServiceFactory().create({name: 'Implementaciones', permissions: [], readonly: false}))._id.toString();
        defaultRoleId = (await RoleServiceFactory().create({name: 'Desarrollo', permissions: [], readonly: false}))._id.toString();
        otherRoleId = (await RoleServiceFactory().create({name: 'Restricted', permissions: [], readonly: false}))._id.toString();
        UserServiceFactory();
        db = new sqlite(file);
        app = Fastify({logger: false, ajv: {customOptions: {validateSchema: false}}});
        app.addHook('onRequest', (req, reply, done) => { jwtMiddleware(req, reply, done); });
        app.addHook('onRequest', rbacMiddleware);
        registerExternalAuthProvider(LdapServiceFactory());
        app.register(UserRoutes);
        app.register(LdapRoutes);
        await app.ready();
        vi.spyOn(console, 'error').mockImplementation(() => {});
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        vi.spyOn(console, 'info').mockImplementation(() => {});
    });
    beforeEach(() => {
        db.prepare('DELETE FROM users').run();
        for (const mock of Object.values(ldap)) mock.mockReset();
        ldap.bind.mockResolvedValue(undefined);
        ldap.unbind.mockResolvedValue(undefined);
        ldap.search.mockImplementation(async (_dn, options) => ({searchEntries: options.scope === 'base'
            ? [directoryEntry]
            : [{cn: 'Implementaciones'}]}));
        DraxConfig.set('DRAX_LDAP_ENABLED', 'true');
        DraxConfig.set('DRAX_LDAP_ROLE_MAPPING', undefined);
        DraxConfig.set('DRAX_LDAP_DEFAULT_TENANT', undefined);
        DraxConfig.set('DRAX_LDAP_DEBUG', 'false');
        DraxConfig.set('DRAX_LDAP_URL', 'ldap://127.0.0.1:389');
        DraxConfig.set('DRAX_LDAP_USERS_DN', 'ou=people,dc=example,dc=test');
        DraxConfig.set('DRAX_LDAP_GROUPS_DN', 'ou=group,dc=example,dc=test');
        DraxConfig.set('DRAX_LDAP_DEFAULT_ROLE', 'Desarrollo');
        DraxConfig.set(IdentityConfig.RememberMeEnabled, 'false');
    });
    afterAll(async () => {
        await app?.close();
        db?.close();
        if (directory) rmSync(directory, {recursive: true, force: true});
        vi.restoreAllMocks();
        for (const key of Object.keys(DraxConfig.getAll())) delete DraxConfig.getAll()[key];
        Object.assign(DraxConfig.getAll(), config);
    });

    it('distinguishes bind, group search and role failures without exposing credentials or changing the 401', async () => {
        const info = vi.spyOn(console, 'debug').mockImplementation(() => {});
        try {
            const errors = vi.mocked(console.error);
            errors.mockClear();
            ldap.bind.mockRejectedValueOnce(new InvalidCredentialsError(''));
            const baseline = await login();
            expect(baseline.statusCode).toBe(401);
            expect(info).not.toHaveBeenCalled();
            expect(errors).toHaveBeenCalledWith('[LDAP]', expect.objectContaining({
                reqId: expect.any(String), stage: 'bind', code: 49, error: 'InvalidCredentialsError',
                diagnostic: 'Sin detalle adicional del servidor LDAP'
            }));
            DraxConfig.set('DRAX_LDAP_DEBUG', 'true');
            ldap.bind.mockRejectedValueOnce(new InvalidCredentialsError('Account locked, password=Directory-Password-42!'));
            expect((await login()).body).toBe(baseline.body);
            expect(errors).toHaveBeenLastCalledWith('[LDAP]', expect.objectContaining({
                diagnostic: expect.stringContaining('Account locked')
            }));
            ldap.search.mockResolvedValueOnce({searchEntries: [directoryEntry]}).mockRejectedValueOnce(new NoSuchObjectError());
            expect((await login()).body).toBe(baseline.body);
            expect(info).toHaveBeenCalledWith('[LDAP]', expect.objectContaining({event: 'Group search started'}));
            expect(errors).toHaveBeenLastCalledWith('[LDAP]', expect.objectContaining({
                stage: 'group search', code: 32, groupsDn: 'ou=group,dc=example,dc=test'
            }));
            DraxConfig.set('DRAX_LDAP_ROLE_MAPPING', '{"MissingRole":"MissingRole"}');
            ldap.search.mockResolvedValueOnce({searchEntries: [directoryEntry]}).mockResolvedValueOnce({searchEntries: [{cn: 'MissingRole'}]});
            expect((await login()).body).toBe(baseline.body);
            const events = info.mock.calls.map(([, event]) => event);
            const last = errors.mock.calls.at(-1)![1];
            expect(last).toMatchObject({event: 'Role resolution failed', role: 'MissingRole'});
            expect(events).toContainEqual(expect.objectContaining({event: 'Bind succeeded', reqId: last.reqId}));
            expect(JSON.stringify([events, errors.mock.calls])).not.toMatch(/ldap\.user|ldap@example|Directory-Password/);
        } finally {
            info.mockRestore();
        }
    });

    it('provisions once with the role named by the LDAP group and without a password', async () => {
        const response = await login();
        expect(response.statusCode).toBe(200);
        expect(response.json()).toEqual({accessToken: expect.any(String)});
        const user = raw();
        expect(user).toMatchObject({origin: 'LDAP', password: null, role: roleId,
            authSubject: 'cn=ldap.user,ou=people,dc=example,dc=test'});
        const me = await app.inject({url: '/api/auth/me', headers: {authorization: `Bearer ${response.json().accessToken}`}});
        expect(me.statusCode).toBe(200);
        expect(me.json().username).toBe('ldap.user');
        expect(me.json()).not.toHaveProperty('authSubject');
        expect(JSON.stringify(me.json())).not.toContain('Directory-Password');
        expect((await login()).statusCode).toBe(200);
        expect(raw()._id).toBe(user._id);
    });

    it('preserves an existing ID and replaces an administrator-assigned role', async () => {
        expect((await login()).statusCode).toBe(200);
        const id = raw()._id;
        db.prepare('UPDATE users SET role = ? WHERE _id = ?').run(otherRoleId, id);
        ldap.search.mockResolvedValueOnce({searchEntries: [directoryEntry]})
            .mockResolvedValueOnce({searchEntries: [{cn: 'OtherGroup'}]});
        expect((await login()).statusCode).toBe(200);
        expect(raw()).toMatchObject({_id: id, role: defaultRoleId});
    });

    it('refuses LDAP provisioning when the initial role requires a persistent tenant', async () => {
        await RoleServiceFactory().create({
            name: 'TenantRequired', permissions: [], readonly: false, tenantPolicy: TenantPolicy.Required
        });
        ldap.search.mockResolvedValueOnce({searchEntries: [directoryEntry]})
            .mockResolvedValueOnce({searchEntries: [{cn: 'TenantRequired'}]});
        expect((await login()).statusCode).toBe(401);
        expect(raw()).toBeUndefined();
    });

    it('rejects LDAP login and renewal for a user assigned to an inactive tenant', async () => {
        DraxConfig.set(IdentityConfig.RememberMeEnabled, 'true');
        const response = await login('ldap.user', 'Directory-Password-42!', true);
        expect(response.statusCode).toBe(200);
        const tenant = await TenantServiceFactory().create({name: 'Inactive LDAP tenant', active: false});
        await UserServiceFactory().updatePartial(raw()._id, {tenant: tenant._id.toString()});

        expect((await login()).statusCode).toBe(401);
        const refresh = await app.inject({
            method: 'POST', url: '/api/auth/refresh', payload: {refreshToken: response.json().refreshToken}
        });
        expect(refresh.statusCode).toBe(401);
    });

    it('keeps an existing profile when LDAP has no mail but refuses a new incomplete account', async () => {
        expect((await login()).statusCode).toBe(200);
        ldap.search.mockImplementation(async (_dn, options) => ({searchEntries: options.scope === 'base'
            ? [{...directoryEntry, mail: undefined}]
            : [{cn: 'Implementaciones'}]}));
        expect((await login()).statusCode).toBe(200);
        expect(raw().email).toBe('ldap@example.test');
        db.prepare('DELETE FROM users').run();
        expect((await login()).statusCode).toBe(401);
        expect(raw()).toBeUndefined();
    });

    it('never falls back to an imported local password for a directory account', async () => {
        expect((await login()).statusCode).toBe(200);
        db.prepare('UPDATE users SET password = ?').run(AuthUtils.hashPassword('Local-Password-42!'));
        ldap.bind.mockRejectedValue(new InvalidCredentialsError());
        expect((await login('ldap.user', 'Local-Password-42!')).statusCode).toBe(401);
        ldap.bind.mockRejectedValue(new Error('directory is down'));
        expect((await login('ldap.user', 'Local-Password-42!')).statusCode).toBe(503);
    });

    it('rejects disabled accounts and changed LDAP identity bindings', async () => {
        expect((await login()).statusCode).toBe(200);
        db.prepare('UPDATE users SET active = 0').run();
        expect((await login()).statusCode).toBe(401);
        db.prepare("UPDATE users SET active = 1, authSubject = 'cn=someone-else,dc=example,dc=test'").run();
        expect((await login()).statusCode).toBe(401);
    });

    it('does not link by email or create an account after failed bind', async () => {
        ldap.bind.mockRejectedValueOnce(new InvalidCredentialsError());
        expect((await login()).statusCode).toBe(401);
        expect(raw()).toBeUndefined();
        await UserServiceFactory().create({name: 'Different Local Identity', username: 'different',
            email: 'ldap@example.test', password: 'Local-Password-42!', role: roleId, active: true, phone: ''});
        expect((await login()).statusCode).toBe(401);
        expect(raw()).toBeUndefined();
    });

    it('uses the configured default only when the primary group is absent', async () => {
        ldap.search.mockImplementation(async (_dn, options) => ({
            searchEntries: options.scope === 'base' ? [directoryEntry] : []
        }));
        DraxConfig.set('DRAX_LDAP_DEFAULT_ROLE', 'MissingRole');
        expect((await login()).statusCode).toBe(401);
        expect(raw()).toBeUndefined();
        DraxConfig.set('DRAX_LDAP_DEFAULT_ROLE', 'Desarrollo');
        expect((await login()).statusCode).toBe(200);
        expect(raw().role).toBe(defaultRoleId);
    });

    it.each([
        {scenario: 'the matching group has multiple names', groups: [{cn: ['Implementaciones', 'Support']}]},
        {scenario: 'the matching group has no readable name', groups: [{}]}
    ])(
        'rejects provisioning when $scenario',
        async ({groups}) => {
            ldap.search.mockImplementation(async (_dn, options) => ({
                searchEntries: options.scope === 'base' ? [directoryEntry] : groups
            }));
            expect((await login()).statusCode).toBe(401);
            expect(raw()).toBeUndefined();
        }
    );

    it('refuses password changes and recovery for LDAP accounts', async () => {
        expect((await login()).statusCode).toBe(200);
        const service = UserServiceFactory();
        const id = raw()._id;
        await expect(service.changeUserPassword(id, 'Replacement-Password-42!')).rejects.toBeDefined();
        await expect(service.changeOwnPassword(id, 'Directory-Password-42!', 'Replacement-Password-42!')).rejects.toBeDefined();
        await expect(service.recoveryCode('ldap@example.test')).rejects.toBeDefined();
        expect(raw().password).toBeNull();
    });

    it('uses the existing remember-me session and rotates refresh tokens without a local password', async () => {
        DraxConfig.set(IdentityConfig.RememberMeEnabled, 'true');
        const response = await login('ldap.user', 'Directory-Password-42!', true);
        expect(response.statusCode).toBe(200);
        expect(response.json().refreshToken).toEqual(expect.any(String));
        const rotated = await app.inject({method: 'POST', url: '/api/auth/refresh', payload: {refreshToken: response.json().refreshToken}});
        expect(rotated.statusCode).toBe(200);
        expect(rotated.json().refreshToken).not.toBe(response.json().refreshToken);
        expect(raw().password).toBeNull();
        DraxConfig.set('DRAX_LDAP_ENABLED', 'false');
        const disabled = await app.inject({method: 'POST', url: '/api/auth/refresh', payload: {refreshToken: rotated.json().refreshToken}});
        expect(disabled.statusCode).toBe(401);
    });

    it('does not permit generic user writes or trusted email login to change the authentication source', async () => {
        expect((await login()).statusCode).toBe(200);
        const service = UserServiceFactory();
        const user = raw();
        const profile = {name: user.name, username: user.username, email: user.email, phone: '', role: roleId, active: true};
        await service.update(user._id, {...profile, origin: 'Admin', authProvider: 'Other', authSubject: 'cn=attacker', password: 'Replacement-Password-42!'} as any);
        expect(raw()).toMatchObject({origin: 'LDAP', authSubject: user.authSubject, password: null});
        await service.updatePartial(user._id, {...profile, origin: 'Admin', authProvider: 'Other', authSubject: 'cn=attacker', password: 'Replacement-Password-42!'} as any);
        expect(raw()).toMatchObject({origin: 'LDAP', authSubject: user.authSubject, password: null});
        await expect(service.updatePartial(user._id, {...profile, username: 'renamed'})).rejects.toBeDefined();
        await expect(service.authByEmail(user.email, false, profile as any, {userAgent: 'test', ip: '127.0.0.1'})).rejects.toBeDefined();
        await expect(service.create({...profile, username: 'newldap', email: 'newldap@example.test', origin: 'LDAP', authProvider: 'LDAP',
            authSubject: 'cn=newldap', password: 'Replacement-Password-42!'})).rejects.toBeDefined();
    });

    it('writes only profile fields during a partial update', async () => {
        expect((await login()).statusCode).toBe(200);
        const user = raw();
        await UserServiceFactory().updatePartial(user._id, {phone: '123456', emailVerified: true});
        expect(raw()).toMatchObject({phone: '123456', active: user.active, role: user.role,
            emailVerified: user.emailVerified, authSubject: user.authSubject});
    });

    it('rejects an imported recovery code and LDAP login after the integration is disabled', async () => {
        expect((await login()).statusCode).toBe(200);
        //A code that has not expired: the account is rejected for being external
        db.prepare("UPDATE users SET recoveryCode = 'old-code', recoveryCodeExpiresAt = ?").run(Date.now() + 60000);
        await expect(UserServiceFactory().changeUserPasswordByCode('old-code', 'Replacement-Password-42!'))
            .rejects.toMatchObject({errors: [{field: 'recoveryCode', reason: 'validation.notFound'}]});
        DraxConfig.set('DRAX_LDAP_ENABLED', 'false');
        expect((await login()).statusCode).toBe(401);
        expect(raw().password).toBeNull();
    });

    const localPassword = 'Local-Password-42!';
    const localHash = AuthUtils.hashPassword(localPassword);
    function local() {
        db.prepare("INSERT INTO users (_id, username, name, active, password, email, role, phone, avatar, origin, emailVerified) VALUES ('local-id', ?, 'Initial', 1, ?, 'first@example.test', ?, '123', 'pic', 'Admin', 1)")
            .run('ldap.user', localHash, otherRoleId);
    }
    function mockDirectory(groups: string[], attributes = {}) {
        ldap.search.mockImplementation(async (_dn, options) => ({searchEntries: options.scope === 'base'
            ? [{...directoryEntry, ...attributes}] : groups.map(cn => ({cn}))}));
    }
    function absent() {
        ldap.compare.mockRejectedValueOnce(new NoSuchObjectError());
        ldap.search.mockResolvedValueOnce({searchEntries: []});
        ldap.bind.mockRejectedValueOnce(new InvalidCredentialsError());
    }
    const localLogin = () => login('ldap.user', localPassword);

    it('preserves local auth without touching LDAP when disabled, even with invalid settings', async () => {
        local();
        DraxConfig.set('DRAX_LDAP_ENABLED', false);
        DraxConfig.set('DRAX_LDAP_ROLE_MAPPING', '{');
        expect((await localLogin()).statusCode).toBe(200);
        expect(ldap.compare).not.toHaveBeenCalled();
    });
    it('allows only valid local credentials on confirmed absence', async () => {
        local();
        absent();
        expect((await localLogin()).statusCode).toBe(200);
        absent();
        expect((await login()).statusCode).toBe(401);
        expect(ldap.bind).toHaveBeenCalledTimes(2);
        expect(console.warn).toHaveBeenCalledWith('[LDAP]', expect.objectContaining({reason: 'not-found'}));
    });
    it('authenticates a directory user whose entry is hidden from anonymous searches', async () => {
        ldap.compare.mockRejectedValueOnce(new NoSuchObjectError());
        ldap.search.mockResolvedValueOnce({searchEntries: []});
        expect((await login()).statusCode).toBe(200);
        expect(raw()).toMatchObject({authProvider: 'LDAP', authSubject: directoryEntry.dn, role: roleId});
    });
    it.each([new InvalidCredentialsError('account locked'), new Error('unexpected failure')])(
        'denies fallback for a hidden entry when the bind fails with %s', async error => {
            local();
            ldap.compare.mockRejectedValueOnce(new NoSuchObjectError());
            ldap.search.mockResolvedValueOnce({searchEntries: []});
            ldap.bind.mockRejectedValueOnce(error);
            expect((await localLogin()).statusCode).not.toBe(200);
        });
    it('does not treat lack of anonymous visibility as proof of absence', async () => {
        local();
        ldap.compare.mockRejectedValueOnce(new NoSuchObjectError());
        ldap.search.mockRejectedValueOnce(new NoSuchObjectError());
        ldap.bind.mockRejectedValueOnce(new InvalidCredentialsError());
        expect((await localLogin()).statusCode).toBe(401);
    });
    it.each(['ECONNREFUSED', 'ETIMEDOUT', 'EHOSTUNREACH'])('recovers and records %s before bind', async code => {
        local();
        ldap.compare.mockRejectedValueOnce(Object.assign(new Error('socket failed'), {code}));
        expect((await localLogin()).statusCode).toBe(200);
        expect(console.warn).toHaveBeenCalledWith('[LDAP]', expect.objectContaining({code, fallback: 'allowed'}));
        expect(raw().role).toBe(otherRoleId);
    });
    it.each(['wrong password', 'account disabled', 'data 775, v1db1'])('denies fallback after rejected bind %s', async diagnostic => {
        local();
        ldap.bind.mockRejectedValueOnce(new InvalidCredentialsError(diagnostic));
        expect((await localLogin()).statusCode).toBe(401);
        expect(raw().role).toBe(otherRoleId);
    });
    it.each([{nsAccountLock: 'TRUE'}, {userAccountControl: '514'}, {pwdAccountLockedTime: '20240101120000Z'}])(
        'denies a restricted account %j', async attrs => {
            local();
            mockDirectory([], attrs);
            expect((await localLogin()).statusCode).toBe(401);
        });
    it('rejects configuration errors even with the right local password', async () => {
        local();
        DraxConfig.set('DRAX_LDAP_ROLE_MAPPING', '{');
        const response = await localLogin();
        expect(response.statusCode).toBe(503);
        expect(response.body).not.toContain('DRAX');
        expect(ldap.bind).not.toHaveBeenCalled();
    });
    it('never falls back on a group failure, logs the cause and redacts secrets', async () => {
        local();
        const before = raw();
        const root = new Error('socket failed token=hidden-token');
        const failure = Object.assign(new Error('Connection timeout ' + localPassword), {cause: root, code: 'ETIMEDOUT'});
        ldap.search.mockResolvedValueOnce({searchEntries: [directoryEntry]}).mockRejectedValueOnce(failure);
        const response = await localLogin();
        expect(response.statusCode).toBe(503);
        expect(response.json().i18nMessage).toBe('error.ldapUnavailable');
        expect(response.body).not.toMatch(/stack|timeout|socket|ETIMEDOUT|DRAX|Password|hidden-token/);
        expect(raw()).toEqual(before);
        const errors = vi.mocked(console.error).mock.calls.at(-1)!;
        expect(errors[1]).toMatchObject({stage: 'group search', fallback: 'denied',
            exception: {code: 'ETIMEDOUT', stack: expect.stringContaining('Connection timeout'),
                cause: {message: expect.stringContaining('socket failed')}}});
        expect(JSON.stringify(errors)).not.toMatch(/Local-Password|hidden-token/);
    });
    it('rejects unexpected internal errors instead of trying the local password', async () => {
        local();
        ldap.compare.mockRejectedValueOnce(new TypeError('Internal processing failed'));
        expect((await localLogin()).statusCode).toBe(503);
    });
    it('prioritizes mapping order including integer keys over direct group matches', async () => {
        DraxConfig.set('DRAX_LDAP_ROLE_MAPPING', '{"20":" RESTRICTED ","3":"Desarrollo","sudo":"Implementaciones"}');
        mockDirectory(['Desarrollo', 'sudo', '3', '20']);
        expect((await login()).statusCode).toBe(200);
        expect(raw().role).toBe(otherRoleId);
    });
    it('allows an explicitly mapped administrative role ignoring case and surrounding spaces', async () => {
        await RoleServiceFactory().create({name: 'Admin', permissions: [], readonly: false});
        DraxConfig.set('DRAX_LDAP_ROLE_MAPPING', '{" SuDo ":" admin ","developers":"Restricted"}');
        mockDirectory(['Developers', ' sudo ']);
        expect(AuthUtils.verifyToken((await login()).json().accessToken).roleName).toBe('Admin');
    });
    it('allows direct administrative roles and takes the first match in directory order', async () => {
        await RoleServiceFactory().create({name: 'SuperAdmin', permissions: [], readonly: false, tenantPolicy: TenantPolicy.Forbidden});
        DraxConfig.set('DRAX_LDAP_ROLE_MAPPING', '{"unrelated":"Restricted"}');
        mockDirectory(['Other', ' superADMIN ', 'Desarrollo']);
        expect(AuthUtils.verifyToken((await login()).json().accessToken).roleName).toBe('SuperAdmin');
    });
    it('rejects the first mapped target if missing even if other mappings and roles match', async () => {
        local();
        const before = raw();
        DraxConfig.set('DRAX_LDAP_ROLE_MAPPING', '{"sudo":"Missing","developers":"Restricted"}');
        mockDirectory(['Implementaciones', 'developers', 'sudo']);
        expect((await localLogin()).statusCode).toBe(401);
        expect(raw()).toEqual(before);
        expect(console.error).toHaveBeenCalledWith('[LDAP]', expect.objectContaining({variable: 'DRAX_LDAP_ROLE_MAPPING',
            role: 'Missing', strategy: 'mapping', fallback: 'denied'}));
    });
    it.each([undefined, 'missing'])('rejects an unusable default role %s', async defaultRole => {
        mockDirectory(['unknown']);
        DraxConfig.set('DRAX_LDAP_DEFAULT_ROLE', defaultRole);
        expect((await login()).statusCode).toBe(401);
        expect(raw()).toBeUndefined();
    });
    it('links an exact local identity, preserves its password and internal fields and limits fallback', async () => {
        local();
        const response = await login();
        expect(response.statusCode).toBe(200);
        expect(raw()).toMatchObject({_id: 'local-id', origin: 'Admin', authProvider: null,
            authSubject: directoryEntry.dn, role: roleId, email: directoryEntry.mail, name: 'ldap.user',
            phone: '123', avatar: 'pic', password: localHash, emailVerified: 0});
        ldap.bind.mockRejectedValueOnce(new InvalidCredentialsError());
        expect((await localLogin()).statusCode).toBe(401);
        ldap.bind.mockRejectedValueOnce(new Error('Connection timeout'));
        expect((await localLogin()).statusCode).toBe(200);
        absent();
        expect((await localLogin()).statusCode).toBe(200);
        expect(db.prepare('SELECT count(*) AS n FROM users').get()).toEqual({n: 1});
    });
    it('preserves inactive local accounts without synchronization or fallback', async () => {
        local();
        db.prepare('UPDATE users SET active = 0').run();
        const before = raw();
        expect((await login()).statusCode).toBe(401);
        absent();
        expect((await localLogin()).statusCode).toBe(401);
        expect(raw()).toEqual(before);
    });

    it('applies tenant policy transitions, refreshes LDAP fields and issues updated JWTs', async () => {
        const required = await RoleServiceFactory().create({name: 'Operator', permissions: [], readonly: false, tenantPolicy: TenantPolicy.Required});
        await RoleServiceFactory().create({name: 'Global', permissions: [], readonly: false, tenantPolicy: TenantPolicy.Forbidden});
        expect((await login()).statusCode).toBe(200);
        const before = raw();
        expect(before.tenant).toBeNull();
        mockDirectory(['operator'], {mail: 'updated@example.test'});
        expect((await login()).statusCode).toBe(401);
        expect(raw()).toEqual(before);
        DraxConfig.set('DRAX_LDAP_DEFAULT_TENANT', ' Empresa Principal ');
        const result = await login();
        expect(result.statusCode).toBe(200);
        const tenant = await TenantServiceFactory().findByName('Empresa Principal');
        expect(tenant.active).toBeTruthy();
        expect(raw()).toMatchObject({_id: before._id, role: required._id, tenant: tenant._id, email: 'updated@example.test'});
        expect(AuthUtils.verifyToken(result.json().accessToken)).toMatchObject({roleName: 'Operator', tenantId: tenant._id,
            tenantName: tenant.name});
        DraxConfig.set('DRAX_LDAP_DEFAULT_TENANT', 'Another');
        expect((await login()).statusCode).toBe(200);
        expect(raw().tenant).toBe(tenant._id);
        expect(await TenantServiceFactory().findByName('Another')).toBeFalsy();
        mockDirectory(['Global']);
        const lookup = vi.spyOn(TenantServiceFactory(), 'findById');
        const all = vi.spyOn(TenantServiceFactory(), 'fetchAll');
        const global = await login();
        expect(lookup).not.toHaveBeenCalled();
        expect(all).not.toHaveBeenCalled();
        lookup.mockRestore();
        all.mockRestore();
        expect(AuthUtils.verifyToken(global.json().accessToken)).toMatchObject({roleName: 'Global', tenantId: null});
        expect(raw().tenant).toBeNull();
        expect(await TenantServiceFactory().findById(tenant._id)).toBeTruthy();
    });
    it('uses a matching active tenant case-insensitively for an optional role', async () => {
        const tenant = await TenantServiceFactory().create({name: 'North'});
        DraxConfig.set('DRAX_LDAP_DEFAULT_TENANT', '  NORTH  ');
        expect((await login()).statusCode).toBe(200);
        expect(raw().tenant).toBe(tenant._id);
    });
    it('refuses ambiguous tenant names', async () => {
        await TenantServiceFactory().create({name: 'East'});
        await TenantServiceFactory().create({name: 'EAST'});
        DraxConfig.set('DRAX_LDAP_DEFAULT_TENANT', 'east');
        expect((await login()).statusCode).toBe(401);
        expect(raw()).toBeUndefined();
    });
    it('never reactivates a disabled default tenant', async () => {
        await TenantServiceFactory().create({name: 'West', active: false});
        DraxConfig.set('DRAX_LDAP_DEFAULT_TENANT', 'West');
        expect((await login()).statusCode).toBe(401);
        expect((await TenantServiceFactory().findByName('West')).active).toBe(false);
        expect(raw()).toBeUndefined();
    });
    it('does not replace dangling tenant references or update the role', async () => {
        local();
        db.prepare("UPDATE users SET tenant = 'missing'").run();
        const before = raw();
        DraxConfig.set('DRAX_LDAP_DEFAULT_TENANT', 'Replacement');
        expect((await localLogin()).statusCode).toBe(401);
        expect(raw()).toEqual(before);
        expect(await TenantServiceFactory().findByName('Replacement')).toBeFalsy();
    });
    it.each([TenantPolicy.Required, TenantPolicy.Optional])('rejects failed %s tenant creation before writing a user', async policy => {
        await RoleServiceFactory().create({name: 'Create-' + policy, permissions: [], readonly: false, tenantPolicy: policy});
        mockDirectory(['Create-' + policy]);
        DraxConfig.set('DRAX_LDAP_DEFAULT_TENANT', 'Unavailable');
        const create = vi.spyOn(TenantServiceFactory(), 'create').mockRejectedValueOnce(new Error('write failed'));
        try {
            expect((await login()).statusCode).toBe(401);
            expect(create).toHaveBeenCalledOnce();
            expect(raw()).toBeUndefined();
            expect(console.error).toHaveBeenCalledWith('[LDAP]', expect.objectContaining({
                policy, stage: 'tenant resolution', error: expect.objectContaining({message: 'write failed'})
            }));
        } finally {
            create.mockRestore();
        }
    });
    it('retains a single account and tenant under concurrent logins', async () => {
        DraxConfig.set('DRAX_LDAP_DEFAULT_TENANT', 'Concurrent');
        const responses = await Promise.all([login(), login(), login()]);
        expect(responses.map(response => response.statusCode)).toEqual([200, 200, 200]);
        expect(db.prepare("SELECT count(*) AS n FROM tenants WHERE name = 'Concurrent'").get()).toEqual({n: 1});
        expect(db.prepare('SELECT count(*) AS n FROM users').get()).toEqual({n: 1});
        expect(new Set(responses.map(r => AuthUtils.verifyToken(r.json().accessToken).tenantId))).toEqual(new Set([raw().tenant]));
    });

    it('rejects a submitted identifier colliding with another exact local account', async () => {
        local();
        db.prepare("UPDATE users SET username = 'LDAP.USER'").run();
        expect((await login('LDAP.USER')).statusCode).toBe(401);
        expect(raw('LDAP.USER').authSubject).toBeNull();
        expect(raw()).toBeUndefined();
    });

    it('updates display name and email on subsequent logins without overwriting internal fields', async () => {
        expect((await login()).statusCode).toBe(200);
        db.prepare("UPDATE users SET phone = '123', avatar = 'portrait', emailVerified = 1").run();
        mockDirectory(['Restricted'], {displayName: 'New display name', mail: 'changed@example.test'});
        expect((await login()).statusCode).toBe(200);
        expect(raw()).toMatchObject({name: 'New display name', role: otherRoleId, email: 'changed@example.test',
            emailVerified: 0, phone: '123', avatar: 'portrait', password: null});
    });

    it('rejects an ambiguous role name even if a default exists', async () => {
        await RoleServiceFactory().create({name: 'Duplicate', permissions: [], readonly: false});
        await RoleServiceFactory().create({name: 'DUPLICATE', permissions: [], readonly: false});
        mockDirectory(['duplicate']);
        expect((await login()).statusCode).toBe(401);
        expect(raw()).toBeUndefined();
    });

    it('keeps all local fields intact on a failed email update and creates no session', async () => {
        local();
        db.prepare("INSERT INTO users (_id, username, email, active) VALUES ('other','other','ldap@example.test',1)").run();
        const before = raw();
        const countSessions = () => db.prepare("SELECT 1 FROM sqlite_master WHERE name='user_sessions'").get()
            ? db.prepare('SELECT count(*) AS n FROM user_sessions').get() : {n: 0};
        const sessions = countSessions();
        expect((await localLogin()).statusCode).toBe(401);
        expect(raw()).toEqual(before);
        expect(countSessions()).toEqual(sessions);
    });

    it('rejects a tenant lookup failure without creating a tenant or using local auth', async () => {
        local();
        const before = raw();
        DraxConfig.set('DRAX_LDAP_DEFAULT_TENANT', 'Unreachable');
        const lookup = vi.spyOn(TenantServiceFactory(), 'fetchAll').mockRejectedValueOnce(new Error('database down'));
        const create = vi.spyOn(TenantServiceFactory(), 'create');
        try {
            expect((await localLogin()).statusCode).toBe(401);
            expect(raw()).toEqual(before);
            expect(create).not.toHaveBeenCalled();
            expect(console.error).toHaveBeenCalledWith('[LDAP]', expect.objectContaining({
                variable: 'DRAX_LDAP_DEFAULT_TENANT', stage: 'tenant resolution', fallback: 'denied'
            }));
        } finally {
            lookup.mockRestore();
            create.mockRestore();
        }
    });
});
