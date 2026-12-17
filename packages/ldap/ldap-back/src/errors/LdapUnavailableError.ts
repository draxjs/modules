import {ExternalAuthUnavailableError} from '@drax/identity-back';

export default class LdapUnavailableError extends ExternalAuthUnavailableError {
    constructor() {
        super('error.ldapUnavailable');
    }
}
