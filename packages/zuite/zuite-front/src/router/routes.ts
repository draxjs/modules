import baseRoutes from '../modules/base/routes/index'
import peopleRoutes from '../modules/people/routes/index'
import collectionsRoutes from '../modules/collections/routes/index'
import {IdentityRoutes} from "@drax/identity-vue";
import {SettingRoutes} from "@drax/settings-vue";
import {DynamicEntityCrudRoute} from "@drax/dynamic-vue/routes";
import {DashboardCrudRoute} from "@drax/dashboard-vue";
import {AuditRoutes} from "@drax/audit-vue";
import {MediaRoutes} from "@drax/media-vue";
import {AiRoutes} from "@drax/ai-vue";
import {RecoveryRoutes} from "@drax/recovery-vue";

const routes = [
  ...baseRoutes,
  ...IdentityRoutes,
  ...SettingRoutes,
  ...peopleRoutes,
  ...collectionsRoutes,
  ...DynamicEntityCrudRoute,
  ...DashboardCrudRoute,
  ...AuditRoutes,
  ...MediaRoutes,
  ...RecoveryRoutes,
  ...AiRoutes
]

export default routes
