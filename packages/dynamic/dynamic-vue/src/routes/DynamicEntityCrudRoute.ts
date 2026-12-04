import type {RouteRecordRaw} from 'vue-router';

export const DynamicEntityCrudRoute: RouteRecordRaw[] = [
    {
        name: 'DynamicEntityCrudPage', path: '/crud/dynamic-entity', component: () => import('../pages/crud/DynamicEntityCrudPage.vue'),
        meta: {auth: true, permission: 'dynamicentity:manage'},
    },
    {
        name: 'DynamicEntityCatalogPage', path: '/dynamic-entities', component: () => import('../pages/crud/DynamicEntityCatalogPage.vue'),
        meta: {auth: true, permission: 'dynamicentityrecord:view'},
    },
    {
        name: 'DynamicEntityRecordCrudPage', path: '/crud/dynamic-entity/:tenantSlug/:identifier', component: () => import('../pages/crud/DynamicEntityRecordCrudPage.vue'),
        meta: {auth: true, permission: 'dynamicentityrecord:view'},
    },
];
