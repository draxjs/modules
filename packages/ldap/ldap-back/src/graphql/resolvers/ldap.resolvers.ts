import {BadCredentialsError, ExternalAuthUnavailableError, graphQLLoginContext} from '@drax/identity-back';
import type {ILdapLoginRequest} from '@drax/ldap-share';
import {GraphQLError} from 'graphql';
import LdapServiceFactory from '../../factory/LdapServiceFactory.js';

export default {
    Mutation: {
        ldapLogin: async (_, {input}: {input: ILdapLoginRequest}, context) => {
            try {
                return await LdapServiceFactory().login(input, graphQLLoginContext(context));
            } catch (error) {
                if (error instanceof BadCredentialsError || error instanceof ExternalAuthUnavailableError) {
                    throw new GraphQLError(error.i18nMessage);
                }
                throw new GraphQLError('error.server');
            }
        }
    }
};
