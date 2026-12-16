import {PermissionService, TenantPolicy} from "@drax/identity-back"

const role = {
  name: "SuperAdmin",
  permissions: PermissionService.getPermissions(),
  childRoles: [],
  tenantPolicy: TenantPolicy.Forbidden,
  readonly: true,
  icon: 'mdi-chess-king',
  color: 'indigo'
}

export default role
