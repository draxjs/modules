import { mergeTypeDefs, mergeResolvers  } from '@graphql-tools/merge'
import BaseMerge from '../modules/base/graphql/index.js'
import {commonResolvers, commonTypeDefs} from "@drax/common-back";
import {identityResolvers, identityTypeDefs} from "@drax/identity-back"
import {ldapResolvers, ldapTypeDefs} from '@drax/ldap-back';


let baseMergeResult = await BaseMerge()
const baseTypeDefs = await baseMergeResult.typeDefs;
const baseResolvers = await baseMergeResult.resolvers;

export default async () => {
     const typeDefs =  mergeTypeDefs([baseTypeDefs, commonTypeDefs, identityTypeDefs, ldapTypeDefs]);
     const resolvers =  mergeResolvers([baseResolvers, commonResolvers, identityResolvers, ldapResolvers]);
     return {typeDefs, resolvers}
}

