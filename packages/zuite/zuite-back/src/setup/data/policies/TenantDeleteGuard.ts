import {BadRequestError} from "@drax/common-back";
import {UserServiceFactory, type TenantDeleteGuard} from "@drax/identity-back";

export const projectTenantDeleteGuard: TenantDeleteGuard = async (tenantId) => {
    const user = await UserServiceFactory().findOneBy('tenant', tenantId)
    if (user) {
        const message = 'No podes borrar tenants con usuarios asociados'
        throw new BadRequestError(message, message)
    }
    return true
}
