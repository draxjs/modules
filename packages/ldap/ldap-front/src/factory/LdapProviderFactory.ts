import {HttpGqlClient, HttpGqlClientFactory, HttpRestClientFactory} from '@drax/common-front';
import type {ILdapLoginProvider} from '@drax/ldap-share';
import LdapGqlProvider from '../providers/gql/LdapGqlProvider.js';
import LdapRestProvider from '../providers/rest/LdapRestProvider.js';

export default function LdapProviderFactory(transport = import.meta.env.VITE_HTTP_TRANSPORT || 'REST'): ILdapLoginProvider {
    if (transport === 'GRAPHQL') return new LdapGqlProvider(new HttpGqlClient(HttpGqlClientFactory.getInstance().url));
    if (transport === 'REST') return new LdapRestProvider(HttpRestClientFactory.getInstance());
    throw new Error('LdapProviderFactory: invalid HTTP transport');
}
