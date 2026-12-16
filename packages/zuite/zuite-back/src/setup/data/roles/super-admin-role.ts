import {PermissionService} from "@drax/identity-back"

const role = {
  name: "SuperAdmin",
  permissions: PermissionService.getPermissions(),
  childRoles: [],
  allowPersistentTenant: false,
  readonly: true,
  icon: 'mdi-chess-king',
  color: 'indigo'
}

export default role
