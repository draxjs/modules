import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {DraxConfig} from '@drax/common-back';
import {ldapConfig, LdapConfig} from '../../src/config/LdapConfig.js';
import SetupLdap from '../../src/setup/SetupLdap.js';
import migrate from '../../src/setup/MigrateLdapUsers.js';

vi.mock('../../src/setup/MigrateLdapUsers.js', () => ({default: vi.fn()}));

describe('LDAP startup configuration', () => {
    const previous = {...DraxConfig.getAll()};
    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        vi.mocked(migrate).mockClear();
        DraxConfig.set(LdapConfig.Enabled, true);
        DraxConfig.set(LdapConfig.Url, 'ldap://localhost');
        DraxConfig.set(LdapConfig.UsersDn, 'ou=People');
        DraxConfig.set(LdapConfig.GroupsDn, 'ou=Groups');
    });
    afterEach(() => {
        vi.restoreAllMocks();
        for (const key of Object.keys(DraxConfig.getAll())) delete DraxConfig.getAll()[key];
        Object.assign(DraxConfig.getAll(), previous);
    });
    it('skips all LDAP validation when disabled', async () => {
        DraxConfig.set(LdapConfig.Enabled, false);
        DraxConfig.set(LdapConfig.Url, 'invalid');
        DraxConfig.set(LdapConfig.RoleMapping, 'bad');
        await SetupLdap();
        expect(console.error).not.toHaveBeenCalled();
    });
    it.each([undefined, '{}', ' { } '])('accepts an absent or empty mapping %s', raw => {
        DraxConfig.set(LdapConfig.RoleMapping, raw);
        expect(ldapConfig().roleMapping).toEqual([]);
    });
    it('preserves source order and decodes JSON escapes', () => {
        DraxConfig.set(LdapConfig.RoleMapping, '{"  Sudo ":"Admin","20":"A","3":"B","a\\\"b":" c " }');
        expect(ldapConfig().roleMapping).toEqual([
            {group: 'sudo', role: 'Admin'}, {group: '20', role: 'A'}, {group: '3', role: 'B'}, {group: 'a"b', role: 'c'}
        ]);
    });
    it.each(['', '{', '[]', 'true', 'null', '"group"', '{"a":1}', '{"b":{}}', '{"a":false,"a":"x"}',
        '{" ":"X"}', '{"x":" "}', '{"a":"A","a":"B"}', '{" Sudo":"A","sudo ":"B"}', '{"a":"A","\\u0061":"B"}'
    ])('rejects invalid mappings before migration %s', async raw => {
        DraxConfig.set(LdapConfig.RoleMapping, raw);
        await expect(SetupLdap()).rejects.toMatchObject({statusCode: 503});
        expect(migrate).not.toHaveBeenCalled();
        expect(JSON.stringify(vi.mocked(console.error).mock.calls)).toContain('DRAX_LDAP_ROLE_MAPPING');
    });
});
