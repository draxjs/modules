import {afterAll, afterEach, beforeAll, describe, expect, it, vi} from "vitest"
import {DraxConfig} from "@drax/common-back"
import {IdentityConfig, UserServiceFactory} from "@drax/identity-back"
import {EmailTransportServiceFactory} from "@drax/email-back"
import {TestSetup} from "../setup/TestSetup"

/** Shared by both engines: each repository checks the expiration in its own query. */
const passwordRecoverySuite = (engine: "mongo" | "sqlite") => describe(`Password recovery (${engine})`, () => {
    const testSetup = new TestSetup(engine)
    const post = (url: string, payload: object) => testSetup.fastifyInstance.inject({method: "POST", url, payload})

    beforeAll(async () => {
        await testSetup.setup()
        await UserServiceFactory().create({
            name: "Recover", username: "recover", password: "Original123", email: "recover@example.com",
            phone: "123456789", active: true, role: String(testSetup.adminRole._id),
        })
    })

    afterAll(async () => {
        await testSetup.dropAndClose()
    })

    it("emails a code that changes the password only once", async () => {
        const sendEmail = vi.fn(async (_options: any) => {})
        const transport = vi.spyOn(EmailTransportServiceFactory, "instance", "get").mockReturnValue({sendEmail} as any)
        const requested = await post("/api/users/password/recovery/request", {email: "recover@example.com"})
        transport.mockRestore()
        expect(requested.statusCode).toBe(200)
        const recoveryCode = JSON.stringify(sendEmail.mock.calls).match(/recovery\/complete\/([0-9a-f-]{36})/)?.[1]
        expect(recoveryCode).toBeTruthy()

        const completed = await post("/api/users/password/recovery/complete", {recoveryCode, newPassword: "Changed123"})
        expect(completed.statusCode).toBe(200)
        await expect(testSetup.login("recover", "Changed123")).resolves.toBeTruthy()

        const reused = await post("/api/users/password/recovery/complete", {recoveryCode, newPassword: "Another123"})
        expect(reused.statusCode).toBe(422)
    })

    describe("expiration", () => {
        const complete = (recoveryCode: string, newPassword: string) =>
            post("/api/users/password/recovery/complete", {recoveryCode, newPassword})
        const issueAndWait = async (seconds: number) => {
            const code = await UserServiceFactory().recoveryCode("recover@example.com")
            const now = Date.now()
            vi.spyOn(Date, "now").mockReturnValue(now + seconds * 1000)
            return code
        }

        afterEach(() => {
            vi.restoreAllMocks()
            DraxConfig.set(IdentityConfig.PasswordRecoveryTTLSeconds, undefined)
        })

        it("expires after one hour by default", async () => {
            expect((await complete(await issueAndWait(3601), "Expired123")).statusCode).toBe(422)
            vi.restoreAllMocks()
            expect((await complete(await issueAndWait(3500), "Default123")).statusCode).toBe(200)
        })

        it("uses DRAX_PASSWORD_RECOVERY_TTL_SECONDS", async () => {
            DraxConfig.set(IdentityConfig.PasswordRecoveryTTLSeconds, "60")
            expect((await complete(await issueAndWait(61), "Expired123")).statusCode).toBe(422)
        })

        it("rejects a code issued before expirations existed", async () => {
            const code = await UserServiceFactory().recoveryCode("recover@example.com")
            const user = await UserServiceFactory().findByEmail("recover@example.com")
            await UserServiceFactory()._repository.updatePartial(String(user!._id), {recoveryCodeExpiresAt: null} as any)
            expect((await complete(code, "Expired123")).statusCode).toBe(422)
        })
    })
})

export {passwordRecoverySuite}
