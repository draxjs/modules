import {ForbiddenError} from "@drax/common-back";
import type {IRbac, IRole} from "@drax/identity-share";

type RoleReference = IRole | string | null | undefined

/** A session whose role has childRoles only manages those roles; without childRoles there is no limit. */
function canManageRole(role: RoleReference, rbac: IRbac): boolean {
    const childRoles = rbac.getRole?.childRoles
    if (!childRoles?.length) return true
    const roleId = (typeof role === 'string' ? role : role?._id)?.toString()
    return !!roleId && childRoles.some(childRole => childRole?._id?.toString() === roleId)
}

function assertManageableRole(role: RoleReference, rbac: IRbac): void {
    if (!canManageRole(role, rbac)) {
        throw new ForbiddenError()
    }
}

export default assertManageableRole
export {assertManageableRole, canManageRole}
