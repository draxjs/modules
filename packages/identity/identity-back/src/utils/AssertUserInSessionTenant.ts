import type {IRbac, IUser} from "@drax/identity-share";

/** A session with a tenant can only manage users of that tenant, never users without one. */
function assertUserInSessionTenant(user: IUser | null, rbac: IRbac): void {
    if (rbac.tenantId) {
        rbac.assertTenantId(user?.tenant?._id?.toString())
    }
}

export default assertUserInSessionTenant
export {assertUserInSessionTenant}
