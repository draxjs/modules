import {IAuthUser, IRbac, IRole} from "@drax/identity-share";
import {DraxCache, DraxConfig} from "@drax/common-back";
import RoleServiceFactory from "../factory/RoleServiceFactory.js";
import Rbac from "../rbac/Rbac.js";
import IdentityConfig from "../config/IdentityConfig.js";

const cacheTTL = DraxConfig.getOrLoad(IdentityConfig.RbacCacheTTL, 'number',10000) ;
const draxCache = new DraxCache<IRole>({ ttl: cacheTTL, namespace: 'identity:role' });


async function roleLoader(k):Promise<IRole | null> {
    const roleService = RoleServiceFactory()
    const role: IRole = await roleService.findById(k)
    return role
}

async function rbacMiddleware (request, reply) {
        try{
            if(request.authUser as IAuthUser){
                const authUser: IAuthUser = request.authUser
                const cacheKey = authUser.roleId
                const role : IRole = await draxCache.getOrLoad(cacheKey, roleLoader)
                const rbac: IRbac = new Rbac(authUser,role)
                request.rbac = rbac
                reply.rbac = rbac
            }else{
                const rbac: IRbac = new Rbac(null,null)
                request.rbac = rbac
                reply.rbac = rbac
            }
            return
        }catch (e) {
            console.error(e)
            //Sin devolver reply, con un hook onSend asincrónico el pedido sigue hasta el endpoint
            return reply.code(500).send({ error: 'RBAC ERROR' });
        }
}

export default rbacMiddleware;
export {rbacMiddleware}
