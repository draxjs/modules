import {afterEach, beforeEach, describe, expect, it, vi} from "vitest"
import {DraxConfig} from "@drax/common-back"
import {EmailTransportServiceFactory} from "@drax/email-back"
import UserEmailService from "../../src/services/UserEmailService.js"

const KEYS = ["EMAIL_TYPE", "EMAIL_HOST", "EMAIL_AUTH_USERNAME", "EMAIL_AUTH_PASSWORD", "EMAIL_FROM"]

describe("UserEmailService sender", () => {
    let sendMail: any

    function setup(env: Record<string, string>) {
        KEYS.forEach(key => DraxConfig.set(key, env[key]))
        ;(EmailTransportServiceFactory as any).service = undefined
        sendMail = vi.spyOn(EmailTransportServiceFactory.instance.transporter, "sendMail").mockResolvedValue({} as any)
    }

    beforeEach(() => KEYS.forEach(key => vi.stubEnv(key, "")))

    afterEach(() => {
        vi.unstubAllEnvs()
        KEYS.forEach(key => DraxConfig.set(key, undefined))
        ;(EmailTransportServiceFactory as any).service = undefined
    })

    const account = {EMAIL_TYPE: "smtp", EMAIL_HOST: "localhost", EMAIL_AUTH_PASSWORD: "secret"}

    it.each(["emailVerifyCode", "recoveryCode"] as const)("%s uses EMAIL_FROM when the user is not an address", async method => {
        setup({...account, EMAIL_AUTH_USERNAME: "apikey", EMAIL_FROM: "app@example.com"})
        await UserEmailService[method]("code", "to@example.com")
        expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({from: "app@example.com", to: "to@example.com"}))
    })

    it.each(["emailVerifyCode", "recoveryCode"] as const)("%s uses the account user by default", async method => {
        setup({...account, EMAIL_AUTH_USERNAME: "user@example.com"})
        await UserEmailService[method]("code", "to@example.com")
        expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({from: "user@example.com"}))
    })
})
