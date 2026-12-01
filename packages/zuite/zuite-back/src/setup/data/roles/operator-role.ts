import {DynamicEntityRecordPermissions} from "@drax/dynamic-back";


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
  readonly: true
}

export default role
