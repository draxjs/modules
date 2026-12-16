import {DynamicEntityRecordPermissions} from "@drax/dynamic-back";
import {TenantPolicy} from "@drax/identity-back";


const role = {
  name: "Operator",
  icon: 'mdi-face-agent',
  color: 'orange',
  permissions: [
    DynamicEntityRecordPermissions.View,
    DynamicEntityRecordPermissions.Create,
    DynamicEntityRecordPermissions.Update,
    DynamicEntityRecordPermissions.Delete,

  ],
  childRoles: [
  ],
  readonly: true,
  tenantPolicy: TenantPolicy.Required,
}

export default role
