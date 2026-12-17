import {expect, test} from '@playwright/test';
import {mongoose} from '@drax/common-back';
import {UserModel} from '@drax/identity-back';
import {directoryCredentials, docker, localCredentials, waitForLdap} from './openldap.mjs';

const shared = {page: '/login', endpoint: '/api/auth/login'};
const dedicated = {page: '/test/ldap/fixtures/dedicated.html', endpoint: '/api/ldap/login'};

test.beforeEach(async ({page, baseURL}) => {
    await page.route('**/*', route => {
        if (new URL(route.request().url()).origin === baseURL) return route.continue();
        return route.abort();
    });
});

function responseFor(page, path) {
    return page.waitForResponse(response => new URL(response.url()).pathname === path);
}

async function submit(page, credentials, {form = shared, rememberMe = false} = {}) {
    await page.goto(form.page);
    await page.locator('#username-input').fill(credentials.username);
    await page.locator('#password-input').fill(credentials.password);
    if (rememberMe) await page.getByTestId('remember-me').getByRole('checkbox').check();
    const response = responseFor(page, form.endpoint);
    await page.locator('#submit-button').click();
    return response;
}

async function expectLogin(page, credentials, role, options) {
    const profile = responseFor(page, '/api/auth/me');
    const response = await submit(page, credentials, options);
    expect(response.status()).toBe(200);
    const authenticated = await profile;
    expect(authenticated.status()).toBe(200);
    expect(await authenticated.json()).toMatchObject({username: credentials.username, role: {name: role}});
    await expect(page).toHaveURL(/\/$/);
    return response.json();
}

test('signs in a local user through the shared login', async ({page}) => {
    await expectLogin(page, localCredentials, 'SuperAdmin');
});

test('signs in an LDAP user and assigns the primary group role', async ({page}) => {
    await expectLogin(page, directoryCredentials, 'Implementaciones');
});

test('uses Desarrollo when the directory returns no group', async ({page}) => {
    await expectLogin(page, {...directoryCredentials, username: 'no-group'}, 'Desarrollo');
});

test('keeps the login form open when the LDAP password is incorrect', async ({page}) => {
    const result = await submit(page, {...directoryCredentials, password: 'Incorrect-Test-Password!'});
    expect(result.status()).toBe(401);
    await expect(page.locator('.v-alert')).toBeVisible();
    await expect(page.locator('#submit-button')).toBeEnabled();
    await expect(page).toHaveURL(/\/login(?:\?|$)/);
});

test('refreshes a remembered LDAP session on reload', async ({page}) => {
    const session = await expectLogin(page, directoryCredentials, 'Implementaciones', {rememberMe: true});
    expect(session.refreshToken).toEqual(expect.any(String));
    const {exp} = JSON.parse(Buffer.from(session.accessToken.split('.')[1], 'base64url').toString());
    await page.clock.setFixedTime(new Date((exp - 5) * 1000));

    const refreshed = responseFor(page, '/api/auth/refresh');
    const profile = responseFor(page, '/api/auth/me');
    await page.reload();

    const response = await refreshed;
    expect(response.status()).toBe(200);
    const rotation = await response.json();
    expect(rotation.refreshToken).toEqual(expect.any(String));
    expect(rotation.refreshToken === session.refreshToken).toBe(false);
    expect((await profile).status()).toBe(200);
    await expect(page.locator('#username-input')).not.toBeVisible();
});

test('offers dedicated LDAP authentication over REST and GraphQL', async ({request}) => {
    const rest = await request.post(dedicated.endpoint, {data: {...directoryCredentials, rememberMe: true}});
    expect(rest.status()).toBe(200);
    expect(await rest.json()).toMatchObject({accessToken: expect.any(String), refreshToken: expect.any(String)});

    const graph = await request.post('/graphql', {data: {
        query: 'mutation Login($input: AuthInput!) { ldapLogin(input: $input) { accessToken } }',
        variables: {input: directoryCredentials}
    }});
    expect(graph.status()).toBe(200);
    expect(await graph.json()).toEqual({data: {ldapLogin: {accessToken: expect.any(String)}}});
});

test('opens an Identity session from the dedicated LdapLogin component', async ({page}) => {
    const session = await expectLogin(page, directoryCredentials, 'Implementaciones', {form: dedicated, rememberMe: true});
    expect(session.refreshToken).toEqual(expect.any(String));
});

test('rejects a local account in the dedicated LDAP form', async ({page}) => {
    const response = await submit(page, localCredentials, {form: dedicated});
    expect(response.status()).toBe(401);
    await expect(page.locator('.v-alert')).toBeVisible();
    await expect(page).toHaveURL(/\/test\/ldap\/fixtures\/dedicated\.html$/);
});

test('edits the LDAP user profile through Zuite while preserving server-managed fields', async ({request}) => {
    const initialLogin = await request.post(shared.endpoint, {data: directoryCredentials});
    expect(initialLogin.status()).toBe(200);
    const admin = await request.post(shared.endpoint, {data: localCredentials});
    expect(admin.status()).toBe(200);
    const {accessToken} = await admin.json();
    const mongo = new mongoose.mongo.MongoClient(process.env.DRAX_MONGO_URI);
    try {
        const users = mongo.db().collection(UserModel.collection.name);
        const filter = {username: directoryCredentials.username};
        const projection = {username: 1, name: 1, email: 1, role: 1, active: 1, origin: 1,
            phone: 1, emailVerified: 1, authProvider: 1, authSubject: 1, password: 1};
        const before = await users.findOne(filter, {projection});
        expect(before).toMatchObject({authProvider: 'LDAP', authSubject: expect.any(String)});

        const update = await request.put('/api/users/' + before._id, {
            headers: {authorization: 'Bearer ' + accessToken},
            data: {username: before.username, name: before.name, email: before.email, active: before.active,
                role: before.role.toString(), phone: '123456', authProvider: 'Other', authSubject: 'untrusted',
                emailVerified: !before.emailVerified}
        });
        expect(update.status()).toBe(200);
        expect(await users.findOne(filter, {projection})).toEqual({...before, phone: '123456'});
        expect((await request.post(shared.endpoint, {data: directoryCredentials})).status()).toBe(200);
    } finally {
        await mongo.close();
    }
});

test('reports an LDAP outage and keeps local login available', async ({page}) => {
    test.setTimeout(60_000);
    const container = process.env.ZUITE_LDAP_CONTAINER;
    await docker('stop', '-t', '1', container);
    try {
        const response = await submit(page, directoryCredentials);
        expect(response.status()).toBe(503);
        expect(await response.json()).toMatchObject({error: 'LdapUnavailableError'});
        await expect(page.locator('.v-alert')).toBeVisible();
        await expectLogin(page, localCredentials, 'SuperAdmin');
    } finally {
        await docker('start', container);
        await waitForLdap(container);
    }
});
