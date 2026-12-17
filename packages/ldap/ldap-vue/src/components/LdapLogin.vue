<script setup lang="ts">
import {IdentityLogin, useAuth} from '@drax/identity-vue';
import {LdapProviderFactory} from '@drax/ldap-front';

const emit = defineEmits<{loginSuccess: []}>();
const {loginWithSession} = useAuth();
const provider = LdapProviderFactory();

function login(username: string, password: string, rememberMe = false) {
    return loginWithSession(remembered => provider.login({username, password, rememberMe: remembered}), rememberMe);
}
</script>

<template>
    <IdentityLogin :authenticate="login" @login-success="emit('loginSuccess')" />
</template>
