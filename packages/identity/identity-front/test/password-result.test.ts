import {describe, expect, it, vi} from 'vitest'
import {AuthGqlProvider, AuthRestProvider, UserRestProvider} from '../src/index'

describe('Boolean results of password and avatar operations', () => {
    // Bodies answered by UserController.
    const rest = [
        ['changeOwnPassword', {message: 'Password updated successfully'}, (c: any) => new AuthRestProvider(c).changeOwnPassword('old', 'new')],
        ['recoveryPasswordRequest', {message: 'user.events.recoveryPasswordInfo'}, (c: any) => new AuthRestProvider(c).recoveryPasswordRequest('a@b.co')],
        ['recoveryPasswordComplete', {message: 'action.success'}, (c: any) => new AuthRestProvider(c).recoveryPasswordComplete('code', 'new')],
        ['changeAvatar', {filename: 'me.png', size: 1, mimetype: 'image/png', url: '/me.png'}, (c: any) => new AuthRestProvider(c).changeAvatar(new Blob(['a']) as File)],
        ['changeUserPassword', {message: 'Password updated successfully'}, (c: any) => new UserRestProvider(c).changeUserPassword('1', 'new')],
    ] as const

    it.each(rest)('REST %s returns true on success and propagates the error', async (_name, body, invoke) => {
        expect(await invoke({post: vi.fn(async () => body)})).toBe(true)
        await expect(invoke({post: vi.fn(async () => { throw new Error('rejected') })})).rejects.toThrow('rejected')
    })

    it.each([true, false])('GraphQL returns the server answer: %s', async answer => {
        const provider = new AuthGqlProvider({
            mutation: vi.fn(async () => ({changeOwnPassword: answer})), upload: vi.fn(async () => ({changeAvatar: answer})),
        } as any)
        expect(await provider.changeOwnPassword('old', 'new')).toBe(answer)
        expect(await provider.changeAvatar(new Blob(['a']))).toBe(answer)
    })
})
