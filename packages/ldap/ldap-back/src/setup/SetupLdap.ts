import {registerExternalAuthProvider} from '@drax/identity-back';
import {ldapConfig, ldapEnabled} from '../config/LdapConfig.js';
import LdapServiceFactory from '../factory/LdapServiceFactory.js';
import MigrateLdapUsers from './MigrateLdapUsers.js';

export default async function SetupLdap() {
    if (ldapEnabled()) ldapConfig();
    await MigrateLdapUsers();
    registerExternalAuthProvider(LdapServiceFactory());
}
