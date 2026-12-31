import {afterEach, expect, test, vi} from "vitest"
import HttpGqlClient from "../src/clients/HttpGqlClient"
import NetworkError from "../src/errors/NetworkError"
import ServerError from "../src/errors/ServerError"

const ok = {ok: true, json: async () => ({data: {name: "drax"}})}
const abortError = () => Object.assign(new Error("aborted"), {name: "AbortError"})

//Behaves like fetch: rejects if the signal is, or gets, aborted
function fetchStub(respond: () => Promise<any>) {
    return (_url: string, {signal}: RequestInit) => new Promise((resolve, reject) => {
        if (signal?.aborted) return reject(abortError())
        signal?.addEventListener("abort", () => reject(abortError()))
        respond().then(resolve, reject)
    })
}
const never = () => new Promise(() => undefined)
const options = {headers: {}, timeout: 20}

afterEach(() => vi.unstubAllGlobals())

test.each([
    ["query", (client: HttpGqlClient) => client.query("{a}", {}, options)],
    ["upload", (client: HttpGqlClient) => client.upload(new FormData(), options)],
])("%s: a timeout does not affect later requests", async (_name, send) => {
    const client = new HttpGqlClient()
    vi.stubGlobal("fetch", fetchStub(never))
    await expect(send(client)).rejects.toBeInstanceOf(ServerError)

    vi.stubGlobal("fetch", fetchStub(async () => ok))
    await expect(send(client)).resolves.toEqual({name: "drax"})
})

test("a failed request does not abort later ones when its timeout expires", async () => {
    const client = new HttpGqlClient()
    vi.stubGlobal("fetch", fetchStub(async () => { throw new TypeError("offline") }))
    await expect(client.query("{a}", {}, options)).rejects.toBeInstanceOf(NetworkError)

    await new Promise(resolve => setTimeout(resolve, 40))
    vi.stubGlobal("fetch", fetchStub(async () => ok))
    await expect(client.query("{a}", {}, options)).resolves.toEqual({name: "drax"})
})
