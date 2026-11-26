import {UserController, type ILoginContext} from '@drax/identity-back';
import type {ILdapLoginRequest} from '@drax/ldap-share';
import LdapServiceFactory from '../factory/LdapServiceFactory.js';

export default class LdapController extends UserController {
    protected override authenticate(input: ILdapLoginRequest, context: ILoginContext) {
        return LdapServiceFactory().login(input, context);
    }
}
