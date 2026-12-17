import router from '@/router';
import DedicatedLogin from './DedicatedLogin.vue';

router.addRoute({
    path: '/test/ldap/fixtures/dedicated.html',
    component: DedicatedLogin,
    meta: {auth: false}
});

void import('@/main');
