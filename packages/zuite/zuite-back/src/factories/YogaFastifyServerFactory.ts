import YogaFastifyServer from "../servers/YogaFastifyServer.js";
import {
    jwtMiddleware,
    rbacMiddleware,
    apiKeyMiddleware,
    UserRoutes,
    RoleRoutes,
    TenantRoutes,
    UserApiKeyRoutes,
    UserLoginFailRoutes, UserSessionRoutes
} from "@drax/identity-back"
import {FileRoutes, MediaRoutes} from "@drax/media-back"
import {PersonFastifyRoutes} from "../modules/people/routes/PersonRoutes.js"
import {CountryFastifyRoutes} from "../modules/people/routes/CountryRoutes.js"
import {LanguageFastifyRoutes} from "../modules/people/routes/LanguageRoutes.js"
import {GroupZoneFastifyRoutes} from "../modules/collections/routes/GroupZoneRoutes.js"
import {CovenantFastifyRoutes} from "../modules/collections/routes/CovenantRoutes.js"

import ModuleMerger from "../merge/ModuleMerger.js";
import {DynamicEntityRoutes, DynamicEntityRecordRoutes} from "@drax/dynamic-back";
import {DashboardRoutes} from "@drax/dashboard-back";
import {AuditRoutes} from "@drax/audit-back";
import {SettingRoutes} from "@drax/settings-back";
import {LdapRoutes} from '@drax/ldap-back';
import {AILogRoutes,AIRoutes, DraxAgentRoutes, AgentSessionRoutes, TTSRoutes, TTSVoiceRoutes} from "@drax/ai-back";
import {CrudSavedQueryFastifyRoutes} from "@drax/crud-back";

import {RecoveryFastifyRoutes} from "@drax/recovery-back";


import {AiTestRoutes} from "../modules/base/routes/AiTestRoutes.js";


const {typeDefs, resolvers} = await ModuleMerger()

function YogaFastifyServerFactory(rootDir:string) {
    const server = new YogaFastifyServer(typeDefs, resolvers, rootDir);
    server.fastifyDecorateRequest('authUser',null)
    server.fastifyHook('onRequest',jwtMiddleware)
    server.fastifyHook('onRequest',apiKeyMiddleware)
    server.fastifyHook('onRequest',rbacMiddleware)




    server.fastifyRegister(UserRoutes)
    server.fastifyRegister(LdapRoutes)
    server.fastifyRegister(RoleRoutes)
    server.fastifyRegister(TenantRoutes)
    server.fastifyRegister(UserApiKeyRoutes)
    server.fastifyRegister(UserLoginFailRoutes)
    server.fastifyRegister(UserSessionRoutes)

    server.fastifyRegister(CrudSavedQueryFastifyRoutes)

    server.fastifyRegister(MediaRoutes)
    server.fastifyRegister(FileRoutes)
    server.fastifyRegister(SettingRoutes)

    server.fastifyRegister(PersonFastifyRoutes)
    server.fastifyRegister(CountryFastifyRoutes)
    server.fastifyRegister(LanguageFastifyRoutes)

    server.fastifyRegister(GroupZoneFastifyRoutes)
    server.fastifyRegister(CovenantFastifyRoutes)

    server.fastifyRegister(DynamicEntityRoutes)
    server.fastifyRegister(DynamicEntityRecordRoutes)
    server.fastifyRegister(DashboardRoutes)
    server.fastifyRegister(AuditRoutes)

    server.fastifyRegister(AILogRoutes)
    server.fastifyRegister(AIRoutes)
    server.fastifyRegister(TTSRoutes)
    server.fastifyRegister(TTSVoiceRoutes)
    server.fastifyRegister(DraxAgentRoutes)
    server.fastifyRegister(AgentSessionRoutes)

    server.fastifyRegister(AiTestRoutes)

    server.fastifyRegister(RecoveryFastifyRoutes)

    return server
}

export default YogaFastifyServerFactory
