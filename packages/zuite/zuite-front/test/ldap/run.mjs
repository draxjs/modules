import {execFile, spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {copyFile, glob, mkdir, mkdtemp, rm, symlink, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {promisify} from 'node:util';
import {MongoMemoryServer} from 'mongodb-memory-server';
import {localCredentials, removeLdap, startLdap} from './openldap.mjs';

const exec = promisify(execFile);
const repo = fileURLToPath(new URL('../../../../../', import.meta.url));
const front = fileURLToPath(new URL('../../', import.meta.url));
const back = join(repo, 'packages/zuite/zuite-back');
const directory = await mkdtemp(join(tmpdir(), 'drax-zuite-ldap-'));
const dist = join(directory, 'dist');
const container = 'drax-zuite-ldap-' + randomUUID();

async function buildZuite() {
    process.env.VITE_HTTP_TRANSPORT = 'REST';
    process.env.VITE_DRAX_REMEMBER_ME_ENABLED = 'true';
    const {build} = await import('vite');
    await build({
        root: front,
        envDir: directory,
        build: {
            outDir: join(directory, 'web'),
            rollupOptions: {
                input: [join(front, 'index.html'), join(front, 'test/ldap/fixtures/dedicated.html')]
            }
        }
    });

    await exec('npm', ['run', 'tsc', '--workspace', '@drax/zuite-back', '--', '--outDir', dist], {cwd: repo});
    const source = join(back, 'src');
    for await (const file of glob('**/*.graphql', {cwd: source})) {
        const target = join(dist, file);
        await mkdir(dirname(target), {recursive: true});
        await copyFile(join(source, file), target);
    }
    await symlink(join(repo, 'node_modules'), join(directory, 'node_modules'), 'junction');
    await writeFile(join(directory, 'package.json'), '{"type":"module"}\n');
}

function importZuite(file) {
    return import(pathToFileURL(join(dist, file)).href);
}

async function runPlaywright(origin) {
    const cli = fileURLToPath(import.meta.resolve('@playwright/test/cli'));
    const config = fileURLToPath(new URL('./playwright.config.mjs', import.meta.url));
    const child = spawn(process.execPath, [cli, 'test', '--config', config, ...process.argv.slice(2)], {
        stdio: 'inherit',
        env: {
            ...process.env,
            ZUITE_LDAP_ORIGIN: origin,
            ZUITE_LDAP_CONTAINER: container,
            ZUITE_LDAP_RESULTS: join(directory, 'test-results')
        }
    });
    const [code] = await once(child, 'exit');
    process.exitCode = code ?? 1;
}

let ldapStarted = false;
let mongo;
let mongoose;
let server;

try {
    await buildZuite();
    ldapStarted = true;
    const ldapUrl = await startLdap(container);
    mongo = await MongoMemoryServer.create();
    const files = join(directory, 'files');
    await mkdir(files);
    Object.assign(process.env, {
        AI_PROVIDER: 'Ollama',
        DRAX_DB_ENGINE: 'mongo',
        DRAX_MONGO_URI: mongo.getUri('zuite_ldap_playwright'),
        DRAX_FILE_DIR: files,
        DRAX_JWT_SECRET: randomUUID(),
        DRAX_JWT_EXPIRATION: '90s',
        DRAX_REMEMBER_ME_ENABLED: 'true',
        DRAX_LDAP_ENABLED: 'true',
        DRAX_LDAP_STARTTLS: 'false',
        DRAX_LDAP_URL: ldapUrl,
        DRAX_LDAP_USERS_DN: 'ou=people,dc=example,dc=test',
        DRAX_LDAP_GROUPS_DN: 'ou=group,dc=example,dc=test',
        DRAX_LDAP_DEFAULT_ROLE: 'Desarrollo'
    });

    ({mongoose} = await import('@drax/common-back'));
    const {RoleServiceFactory} = await import('@drax/identity-back');
    const {default: rootUser} = await importZuite('setup/data/users/root-user.js');
    rootUser.password = localCredentials.password;
    const {default: setupDrax} = await importZuite('setup/SetupDrax.js');
    await setupDrax();
    for (const name of ['Implementaciones', 'Desarrollo']) {
        await RoleServiceFactory().create({name, permissions: []});
    }

    const {default: createServer} = await importZuite('factories/YogaFastifyServerFactory.js');
    ({fastifyServer: server} = createServer(directory));
    server.log.level = 'silent';
    await runPlaywright(await server.listen({host: '127.0.0.1', port: 0}));
} finally {
    try {
        await server?.close();
    } finally {
        const results = await Promise.allSettled([
            ldapStarted ? removeLdap(container) : undefined,
            (async () => {
                try {
                    await mongoose?.disconnect();
                } finally {
                    await mongo?.stop();
                }
            })()
        ]);
        await rm(directory, {recursive: true, force: true});
        for (const result of results) {
            if (result.status === 'rejected') {
                console.error(result.reason);
                process.exitCode = 1;
            }
        }
    }
}

// Zuite's MongoDB connector schedules a reconnect on disconnect.
process.exit(process.exitCode);
