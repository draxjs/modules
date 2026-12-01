import {dynamicEntityManage, dynamicRecordPermissions} from '@drax/dynamic-share';

export const DynamicEntityPermissions = {
    Manage: dynamicEntityManage,
    View: dynamicEntityManage,
    Create: dynamicEntityManage,
    Update: dynamicEntityManage,
    Delete: dynamicEntityManage,
};

export const DynamicEntityRecordPermissions = {
    ...dynamicRecordPermissions,
    // Crud requires Manage in the permission contract. Each operation checks its literal permission.
    Manage: dynamicRecordPermissions.View,
};
