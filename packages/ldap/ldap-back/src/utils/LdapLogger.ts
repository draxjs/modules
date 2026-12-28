import {createHash, randomUUID} from 'node:crypto';
import {DraxConfig} from '@drax/common-back';
import type {AuthLogger} from '@drax/identity-back';
import {LdapConfig} from '../config/LdapConfig.js';

export function createLdapLogger(reqId?: string, username?: string, password?: string): AuthLogger {
    const verbose = DraxConfig.getOrLoad(LdapConfig.Debug, 'boolean', false);
    const correlation = reqId || randomUUID();
    const user = typeof username === 'string' && username && createHash('sha256').update(username).digest('hex').slice(0, 12);
    function clean(value: unknown, depth = 0): unknown {
        if (depth > 8) return '[truncated]';
        if (typeof value === 'string') {
            let text = value.replace(/\b(\w*(?:password|credentials?|token|secret|authorization|hash|cookie))["']?\s*[:=].*/gi, '$1=[REDACTED]');
            if (typeof password === 'string' && password) text = text.split(password).join('[REDACTED]');
            if (typeof username === 'string' && username) text = text.split(username).join('[USER]');
            return text
                .replace(/Bearer\s+\S+|\$2[aby]\$\d+\$\S+|eyJ[\w-]+\.[\w-]+\.[\w-]+|[\w.+-]+@[\w.-]+/gi, '[REDACTED]')
                .replace(/\b(cn|uid)=(?!<usuario>)[^,\r\n]+/gi, '$1=[USER]');
        }
        if (value instanceof Error) {
            const e = value as NodeJS.ErrnoException & {address?: string, port?: number, cause?: unknown, errors?: unknown};
            const issues = Array.isArray(e.errors) ? e.errors.map(issue => issue instanceof Error
                ? issue : {field: issue?.field, reason: issue?.reason}) : undefined;
            return clean({name: e.name, issues, message: e.message, code: e.code, stack: e.stack, cause: e.cause,
                syscall: e.syscall, address: e.address, port: e.port}, depth + 1);
        }
        if (Array.isArray(value)) return value.map(item => clean(item, depth + 1));
        if (value && typeof value === 'object') {
            return Object.fromEntries(Object.entries(value).filter(([,v]) => v !== undefined)
                .map(([key, v]) => [key, /password|token|secret|credential|hash|authorization/i.test(key)
                    ? '[REDACTED]' : clean(v, depth + 1)]));
        }
        return value;
    }
    function log(level: 'info' | 'debug' | 'warn' | 'error', event: string, details?: Record<string, unknown>) {
        const variable = details?.stage === 'tenant resolution' && details.existingTenant == null
            ? {variable: LdapConfig.DefaultTenant} : {};
        console[level]('[LDAP]', {time: new Date().toISOString(), level, reqId: correlation, user, event, ...variable,
            ...clean(details) as Record<string, unknown>});
    }
    return {
        debug(event, details) { if (verbose) log('debug', event, details); },
        info(event, details) { log('info', event, details); },
        warn(event, details) { log('warn', event, details); },
        error(event, details) { log('error', event, details); }
    };
}
