import {CrudEventEmitter} from '@drax/crud-back';
import type {IDraxCrudEvent} from '@drax/crud-share';
import type {IUser} from '@drax/identity-share';
import type {ILoginContext} from '../services/ExternalAuthProvider.js';

export function graphQLLoginContext({req, request}: {
    req?: {ip?: string; id?: string};
    request?: {headers: Pick<Headers, 'get'>};
} = {}): ILoginContext {
    return {
        ip: req?.ip ?? '',
        userAgent: request?.headers.get('user-agent') ?? '',
        requestId: req?.id
    };
}

export function auditLogin(user: IUser, session: string, context: ILoginContext) {
    const eventData: IDraxCrudEvent = {
        action: 'loggedIn',
        entity: 'User',
        resourceId: user._id.toString(),
        postItem: null,
        preItem: null,
        detail: `User ${user.username} logged in.`,
        timestamp: new Date(),
        ip: context.ip,
        userAgent: context.userAgent,
        requestId: context.requestId,
        user: {
            id: user._id.toString(),
            username: user.username,
            role: {
                id: user.role?._id?.toString(),
                name: user.role?.name,
            },
            tenant: {
                id: user.tenant?._id?.toString(),
                name: user.tenant?.name,
            },
            apiKey: {
                id: null,
                name: null,
            },
            session,
        }
    }
    CrudEventEmitter.getInstance().emitCrudEvent(eventData)
}
