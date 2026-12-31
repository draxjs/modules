import {expect, test, vi} from "vitest"
import {CommonController} from "../../src/controllers/CommonController"
import UniqueError from "../../src/errors/UniqueError"

test("handleError answers UniqueError with its own status and body", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    const send = vi.fn()
    const reply = {status: vi.fn(() => ({send}))}

    new CommonController().handleError(new UniqueError("Email in use", "User", "email"), reply)

    expect(reply.status).toHaveBeenCalledWith(400)
    expect(send).toHaveBeenCalledWith(expect.objectContaining({error: "UniqueError", i18nMessage: "error.unique"}))
})
