import {execFile} from 'node:child_process';
import {join} from 'node:path';
import {setTimeout} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';

const exec = promisify(execFile);
const image = 'osixia/openldap@sha256:18742e9c449c9c1afe129d3f2f3ee15fb34cc43e5f940a20f3399728f41d7c28';
const fixtures = fileURLToPath(new URL('../../../../ldap/ldap-back/tools/ldap/', import.meta.url));

export const directoryCredentials = {username: 'ldap.user', password: 'Directory-Test-Only-42!'};
export const localCredentials = {username: 'root', password: 'Zuite-Root-Test-Only-42!'};

export function docker(...args) {
    return exec('docker', args, {timeout: 120_000});
}

export async function waitForLdap(container) {
    const deadline = Date.now() + 45_000;
    while (true) {
        try {
            await exec('docker', ['exec', container, 'ldapwhoami', '-x', '-H', 'ldap://localhost',
                '-D', 'cn=ldap.user,ou=people,dc=example,dc=test', '-w', directoryCredentials.password], {timeout: 3_000});
            return;
        } catch (error) {
            if (Date.now() >= deadline) throw new Error('OpenLDAP did not become ready', {cause: error});
            await setTimeout(350);
        }
    }
}

export async function startLdap(container) {
    await docker('run', '-d', '--name', container, '-p', '127.0.0.1::389',
        '-e', 'LDAP_DOMAIN=example.test', '-e', 'LDAP_TLS=false',
        '-e', 'LDAP_ADMIN_PASSWORD=Fixture-Test-Only-42!',
        '-v', join(fixtures, 'users.ldif') + ':/container/service/slapd/assets/config/bootstrap/ldif/custom/50-users.ldif:ro',
        '-v', join(fixtures, 'access.ldif') + ':/tmp/drax-test-access.ldif:ro',
        image, '--copy-service');
    await waitForLdap(container);
    await docker('exec', container, 'ldapmodify', '-Q', '-Y', 'EXTERNAL', '-H', 'ldapi:///', '-f', '/tmp/drax-test-access.ldif');
    const {stdout} = await docker('port', container, '389/tcp');
    const port = stdout.trim().split(':').pop();
    if (!/^\d+$/.test(port)) throw new Error('OpenLDAP has no published port');
    return 'ldap://127.0.0.1:' + port;
}

export async function removeLdap(container) {
    try {
        await docker('rm', '-f', container);
    } catch (error) {
        if (!error.stderr?.includes('No such container')) throw error;
    }
}
