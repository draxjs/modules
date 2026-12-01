import type {RouteRecordRaw} from 'vue-router';
import {dynamicEntityManage, dynamicRecordPermissions} from '@drax/dynamic-share';

export const DynamicEntityCrudRoute: RouteRecordRaw[] = [
    {
        name: 'DynamicEntityCrudPage', path: '/crud/dynamic-entity', component: () => import('../pages/crud/DynamicEntityCrudPage.vue'),
        meta: {auth: true, permission: dynamicEntityManage},
    },
    {
        name: 'DynamicEntityCatalogPage', path: '/dynamic-entities', component: () => import('../pages/crud/DynamicEntityCatalogPage.vue'),
        meta: {auth: true, permission: dynamicRecordPermissions.View},
    },
    {
        name: 'DynamicEntityRecordCrudPage', path: '/crud/dynamic-entity/:tenantSlug/:identifier', component: () => import('../pages/crud/DynamicEntityRecordCrudPage.vue'),
        meta: {auth: true, permission: dynamicRecordPermissions.View},
    },
];
