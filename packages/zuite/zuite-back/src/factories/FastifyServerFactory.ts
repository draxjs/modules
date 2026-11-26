import FastifyServer from "../servers/FastifyServer.js";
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
import {MediaRoutes, FileRoutes} from "@drax/media-back"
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
import {AiTestRoutes} from "../modules/base/routes/AiTestRoutes.js";
import {RecoveryFastifyRoutes} from "@drax/recovery-back";

function FastifyServerFactory(rootDir:string) {
    const server = new FastifyServer(rootDir);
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

    server.fastifyRegister(MediaRoutes)
    server.fastifyRegister(FileRoutes)

    server.fastifyRegister(SettingRoutes)
    server.fastifyRegister(RecoveryFastifyRoutes)

    server.fastifyRegister(PersonFastifyRoutes)
    server.fastifyRegister(CountryFastifyRoutes)
    server.fastifyRegister(LanguageFastifyRoutes)

    server.fastifyRegister(GroupZoneFastifyRoutes)
    server.fastifyRegister(CovenantFastifyRoutes)

    server.fastifyRegister(DynamicEntityRoutes)
    server.fastifyRegister(DynamicEntityRecordRoutes)
    server.fastifyRegister(DashboardRoutes)
    server.fastifyRegister(AuditRoutes)
    server.fastifyRegister(AiTestRoutes)
    return server
}

export default FastifyServerFactory
