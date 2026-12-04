const view = 'dynamicentityrecord:view';

export const DynamicEntityRecordPermissions = {
    Manage: view,
    View: view,
    Create: 'dynamicentityrecord:create',
    Update: 'dynamicentityrecord:update',
    Delete: 'dynamicentityrecord:delete',
    DeleteAll: 'dynamicentityrecord:deleteAll',
} as const;
