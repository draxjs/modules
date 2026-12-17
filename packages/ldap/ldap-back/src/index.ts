import {fileURLToPath} from 'node:url';
import {GraphqlMerger} from '@drax/common-back';

const graphql = fileURLToPath(new URL('./graphql', import.meta.url));
export const ldapTypeDefs = await GraphqlMerger.mergeTypeDefs(graphql);
export const ldapResolvers = await GraphqlMerger.mergeResolvers(graphql);

export {LdapConfig} from './config/LdapConfig.js';
export {default as LdapController} from './controller/LdapController.js';
export {default as LdapRoutes} from './routes/LdapRoutes.js';
export {default as LdapService} from './services/LdapService.js';
export {default as LdapServiceFactory} from './factory/LdapServiceFactory.js';
export {default as SetupLdap} from './setup/SetupLdap.js';
