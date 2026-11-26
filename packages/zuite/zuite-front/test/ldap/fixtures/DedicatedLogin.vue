<script setup lang="ts">
import {LdapLogin} from '@drax/ldap-vue';
import {useRouter} from 'vue-router';

const router = useRouter();
</script>

<template>
    <LdapLogin @login-success="router.push('/')" />
</template>
