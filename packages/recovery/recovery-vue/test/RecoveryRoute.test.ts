import {expect, test, vi} from "vitest"
import {RecoveryPermissions} from "../../recovery-back/src/permissions/RecoveryPermissions"
import RecoveryRoutes from "../src/routes/index"

vi.mock("../src/pages/RecoveryPage.vue", () => ({default: {}}))

test("the page requires the permission declared by the back", () => {
    expect(RecoveryPermissions.Manage).toBe("recovery:manage")
    expect(RecoveryRoutes[0].meta).toEqual({auth: true, permission: RecoveryPermissions.Manage})
})
