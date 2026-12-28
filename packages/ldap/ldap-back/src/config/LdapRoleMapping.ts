export type RoleMapping = {group: string, role: string}[];

export function normalizeName(value: string) {
    return value.trim().toLowerCase();
}

export function parseRoleMapping(raw?: string): RoleMapping {
    if (raw === undefined) return [];
    // JSON.parse validates syntax. Read pairs from the source because JS objects lose
    // duplicate keys and enumerate integer keys before other keys.
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Expected a JSON object');
    }
    const pair = /\s*("(?:[^"\\]|\\.)*")\s*:\s*("(?:[^"\\]|\\.)*")\s*[,}]/y;
    const result: RoleMapping = [];
    const seen = new Set<string>();
    const source = raw.trim();
    if (!Object.keys(parsed).length) return [];
    pair.lastIndex = 1;
    while (pair.lastIndex < source.length) {
        const match = pair.exec(source);
        if (!match) throw new Error('Group and role must be strings');
        const group = normalizeName(JSON.parse(match[1]));
        const role = JSON.parse(match[2]).trim();
        if (!group || !role) throw new Error('Empty group or role');
        if (seen.has(group)) throw new Error('Duplicate normalized LDAP group');
        seen.add(group);
        result.push({group, role});
    }
    return result;
}
