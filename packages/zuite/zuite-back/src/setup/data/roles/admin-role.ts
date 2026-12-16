import {PermissionService, TenantPolicy} from "@drax/identity-back"
import {DynamicEntityPermissions} from "@drax/dynamic-back"

const role = {
  name: "Admin",
  get permissions() {
    return PermissionService.getPermissions().filter(permission => permission !== DynamicEntityPermissions.CreateGlobal)
  },
  childRoles: [],
  readonly: true,
  icon: 'mdi-chess-king',
  color: 'indigo',
  tenantPolicy: TenantPolicy.Optional,
}

export default role
