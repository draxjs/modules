import {defineConfig} from '@playwright/test';

export default defineConfig({
    testMatch: 'ldap.spec.mjs',
    workers: 1,
    reporter: 'list',
    outputDir: process.env.ZUITE_LDAP_RESULTS,
    use: {baseURL: process.env.ZUITE_LDAP_ORIGIN}
});
