import {computed} from 'vue';
import {jwtDecodeHelper} from '@drax/identity-front';
import {useAuthStore} from '@drax/identity-vue';

export function useDynamicTenant() {
    const auth = useAuthStore();
    return computed(() => {
        if (!auth.accessToken) return undefined;
        try {
            const {tenantId, id} = jwtDecodeHelper(auth.accessToken) as {tenantId?: string; id?: string};
            return id ? {tenantId: tenantId ?? null, id} : undefined;
        } catch {
            return undefined;
        }
    });
}
