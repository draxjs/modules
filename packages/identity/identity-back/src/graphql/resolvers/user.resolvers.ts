import UserServiceFactory from "../../factory/UserServiceFactory.js";
import {graphQLLoginContext} from '../../utils/AuditLogin.js';
import {GraphQLError} from "graphql";
import {
    ValidationErrorToGraphQLError,
    ValidationError,
    StoreManager,
    BadRequestError,
    ForbiddenError
} from "@drax/common-back";
import {UnauthorizedError} from "@drax/common-back";
import ExternalAuthUnavailableError from '../../errors/ExternalAuthUnavailableError.js';
import BadCredentialsError from "../../errors/BadCredentialsError.js";
import {IDraxPaginateOptions} from "@drax/crud-share";
import UserPermissions from "../../permissions/UserPermissions.js";
import TenantServiceFactory from "../../factory/TenantServiceFactory.js";
import {assertUserInSessionTenant} from "../../utils/AssertUserInSessionTenant.js";
import {assertManageableRole} from "../../utils/AssertManageableRole.js";
import {avatarDir, avatarUrl} from "../../utils/AvatarStorage.js";

export default {
    Query: {
        me: async (_, {}, {authUser}) => {
            try {
                if (authUser) {
                    let userService = UserServiceFactory()
                    let user = await userService.findById(authUser.id)
                    user.password = undefined
                    return user
                }
                throw new UnauthorizedError()
            } catch (e) {
                console.log(e)
                throw new GraphQLError(e.message)
            }

        },
        findUserById: async (_, {id}, {rbac}) => {
            try {
                rbac.assertPermission(UserPermissions.View)
                let userService = UserServiceFactory()
                let user =  await userService.findById(id)
                assertUserInSessionTenant(user, rbac)
                user.password = undefined
                return user
            } catch (e) {
                if (e instanceof UnauthorizedError || e instanceof ForbiddenError) {
                    throw new GraphQLError(e.message)
                }
                throw new GraphQLError('error.server')
            }

        },
        paginateUser: async (_, { options= {page:1, limit:5, orderBy:"", order:"asc", search:"", filters: []} as IDraxPaginateOptions }, {rbac}) => {
            try {
                rbac.assertPermission(UserPermissions.View)
                let userService = UserServiceFactory()

                if(!options.filters){
                    options.filters = []
                }

                if (rbac.getAuthUser.tenantId) {
                    options.filters.push({field: 'tenant', operator: 'eq', value: rbac.getAuthUser.tenantId})
                }
                return await userService.paginate(options)
            } catch (e) {
                if (e instanceof UnauthorizedError || e instanceof ForbiddenError) {
                    throw new GraphQLError(e.message)
                }
                throw new GraphQLError('error.server')
            }
        }
    },
    Mutation: {
        auth: async (_, {input}, context) => {
            try {
                let userService = UserServiceFactory()
                return await userService.auth(input.username, input.password, graphQLLoginContext(context))
            } catch (e) {
                if (e instanceof BadCredentialsError || e instanceof ExternalAuthUnavailableError) {
                    throw new GraphQLError(e.i18nMessage)
                }
                console.error("auth", e)
                throw new GraphQLError('error.server')
            }

        },
        switchTenant: async (_, {input},{rbac, authUser, token}) => {
            try {
                rbac.assertPermission(UserPermissions.SwitchTenant)
                if (authUser && token) {
                    const tenantId = input.tenantId
                    const tenant = await TenantServiceFactory().findById(tenantId);

                    if(!tenant){
                        throw new BadRequestError('Invalid tenantId')
                    }
                    const tenantName = tenant?.name;
                    const userService = UserServiceFactory()
                    let {accessToken} = await userService.switchTenant(token, tenantId, tenantName)
                    return {accessToken}
                } else {
                    throw new UnauthorizedError()
                }
            } catch (e) {
                throw new GraphQLError('error.server')
            }

        },
        createUser: async (_, {input}, {rbac}) => {
            try {
                rbac.assertPermission(UserPermissions.Create)
                if (input.role !== undefined) assertManageableRole(input.role, rbac)
                let userService = UserServiceFactory()
                const user = await userService.create(input, rbac.getAuthUser.tenantId)
                return user
            } catch (e) {
                console.error("createUser", e)
                if (e instanceof ValidationError) {
                    throw ValidationErrorToGraphQLError(e)
                } else if (e instanceof UnauthorizedError || e instanceof ForbiddenError) {
                    throw new GraphQLError(e.message)
                }
                throw new GraphQLError('error.server')
            }

        },
        updateUser: async (_, {id, input}, {rbac}) => {
            try {
                rbac.assertPermission(UserPermissions.Update)
                let userService = UserServiceFactory()
                const preUser = await userService.findById(id)
                assertUserInSessionTenant(preUser, rbac)
                assertManageableRole(preUser?.role, rbac)
                if (input.role !== undefined) assertManageableRole(input.role, rbac)
                const user = await userService.update(id, input, rbac.getAuthUser.tenantId)
                return user
            } catch (e) {
                if (e instanceof ValidationError) {
                    throw ValidationErrorToGraphQLError(e)
                } else if (e instanceof UnauthorizedError || e instanceof ForbiddenError) {
                    throw new GraphQLError(e.message)
                }
                throw new GraphQLError('error.server')
            }
        },
        deleteUser: async (_, {id}, {rbac}) => {
            try {
                rbac.assertPermission(UserPermissions.Delete)
                let userService = UserServiceFactory()
                const preUser = await userService.findById(id)
                assertUserInSessionTenant(preUser, rbac)
                assertManageableRole(preUser?.role, rbac)
                return await userService.delete(id)
            } catch (e) {
                console.error("deleteUser", e)
                if (e instanceof ValidationError) {
                    throw ValidationErrorToGraphQLError(e)
                } else if (e instanceof UnauthorizedError || e instanceof ForbiddenError) {
                    throw new GraphQLError(e.message)
                }
                throw new GraphQLError('error.server')
            }
        },
        changeOwnPassword: async (_, {currentPassword, newPassword}, {authUser}) => {
            try {
                if (!authUser) {
                    throw new UnauthorizedError()
                }
                let userId = authUser.id
                let userService = UserServiceFactory()
                return !!await userService.changeOwnPassword(userId, currentPassword, newPassword)
            } catch (e) {
                if (e instanceof ValidationError) {
                    throw ValidationErrorToGraphQLError(e)
                } else if (e instanceof UnauthorizedError || e instanceof ForbiddenError) {
                    throw new GraphQLError(e.message)
                }
                throw new GraphQLError('error.server')
            }
        },
        changeUserPassword: async (_, {userId, newPassword}, {rbac}) => {
            try {
                rbac.assertPermission(UserPermissions.ChangePassword)
                let userService = UserServiceFactory()
                const preUser = await userService.findById(userId)
                assertUserInSessionTenant(preUser, rbac)
                assertManageableRole(preUser?.role, rbac)
                return !!await userService.changeUserPassword(userId, newPassword)
            } catch (e) {
                if (e instanceof ValidationError) {
                    throw ValidationErrorToGraphQLError(e)
                } else if (e instanceof UnauthorizedError || e instanceof ForbiddenError) {
                    throw new GraphQLError(e.message)
                }
                throw new GraphQLError('error.server')
            }
        },
        changeAvatar: async (_, {file}, {rbac, authUser}) => {
            try {
                rbac.assertAuthenticated()
                const userId = authUser.id

                //console.log("FILE:", file)

                let preFile

                //Yoga PonyfillFile
                if (file.blobParts) {
                    preFile = {
                        filename: file.name,
                        fileStream: file.blobParts,
                        mimetype: file.type,
                        encoding: file.encoding,
                    }
                }


                const storedFile = await StoreManager.saveFile(preFile, avatarDir())
                const urlFile = avatarUrl(storedFile.filename)

                let userService = UserServiceFactory()
                return !!await userService.changeAvatar(userId, urlFile)
            } catch (e) {
                console.error("changeAvatar", e)
                if (e instanceof ValidationError) {
                    throw ValidationErrorToGraphQLError(e)
                } else if (e instanceof UnauthorizedError || e instanceof ForbiddenError) {
                    throw new GraphQLError(e.message)
                }
                throw new GraphQLError('error.server')
            }
        },

    }
}
