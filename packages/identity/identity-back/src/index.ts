export {TenantPolicy} from "@drax/identity-share";
import GraphqlMerge from "./graphql/index.js"
import UserServiceFactory from "./factory/UserServiceFactory.js";
import UserVerificationServiceFactory from './factory/UserVerificationServiceFactory.js';
import RoleServiceFactory from "./factory/RoleServiceFactory.js";
import TenantServiceFactory from "./factory/TenantServiceFactory.js";
import UserApiKeyServiceFactory from "./factory/UserApiKeyServiceFactory.js";
import UserLoginFailServiceFactory from "./factory/UserLoginFailServiceFactory.js";
import UserSessionServiceFactory from "./factory/UserSessionServiceFactory.js";
import PasswordPolicyServiceFactory from "./factory/PasswordPolicyServiceFactory.js";
import UserPasswordHistoryServiceFactory from "./factory/UserPasswordHistoryServiceFactory.js";

import RoleService from "./services/RoleService.js";
import UserService from "./services/UserService.js";
import UserVerificationService from './services/UserVerificationService.js';
import TenantService from "./services/TenantService.js";
import PermissionService from "./services/PermissionService.js";
import UserApiKeyService from "./services/UserApiKeyService.js";
import UserSessionService from "./services/UserSessionService.js";
import UserLoginFailService from "./services/UserLoginFailService.js";
import UserPasswordHistoryService from "./services/UserPasswordHistoryService.js";
import PasswordPolicyService from "./services/PasswordPolicyService.js";
import PasswordPolicyResolver from "./resolver/PasswordPolicyResolver.js";

import Rbac from "./rbac/Rbac.js";

import {UserRoutes} from "./routes/UserRoutes.js";
import {RoleRoutes} from "./routes/RoleRoutes.js";
import {TenantRoutes} from "./routes/TenantRoutes.js";
import {UserApiKeyRoutes} from "./routes/UserApiKeyRoutes.js";
import {UserSessionRoutes} from "./routes/UserSessionRoutes.js";
import {UserLoginFailRoutes} from "./routes/UserLoginFailRoutes.js";

import UserController from "./controllers/UserController.js";
import RoleController from "./controllers/RoleController.js";
import TenantController from "./controllers/TenantController.js";
import UserApiKeyController from "./controllers/UserApiKeyController.js";
import UserSessionController from "./controllers/UserSessionController.js";
import UserLoginFailController from "./controllers/UserLoginFailController.js";

import AuthUtils from "./utils/AuthUtils.js";
import {jwtMiddleware} from "./middleware/jwtMiddleware.js";
import {rbacMiddleware} from "./middleware/rbacMiddleware.js";
import {apiKeyMiddleware} from "./middleware/apiKeyMiddleware.js";

import IdentityConfig from "./config/IdentityConfig.js";
import PasswordPolicyConfig from "./config/PasswordPolicyConfig.js";
import BadCredentialsError from "./errors/BadCredentialsError.js";

import CreateUserIfNotExist from "./setup/CreateUserIfNotExist.js";
import CreateTenantIfNotExist from "./setup/CreateTenantIfNotExist.js";
import CreateOrUpdateRole from "./setup/CreateOrUpdateRole.js";
import LoadPermissions from "./setup/LoadPermissions.js";
import LoadIdentityConfigFromEnv from "./setup/LoadIdentityConfigFromEnv.js";
import RecoveryUserPassword from "./setup/RecoveryUserPassword.js";
import SetProjectPasswordPolicy from "./setup/SetProjectPasswordPolicy.js";

import type {IRoleRepository} from "./interfaces/IRoleRepository";
import type {ITenantRepository} from "./interfaces/ITenantRepository";
import type {TenantDeleteGuard} from "./services/TenantService.js";
import type {IUserRepository, IEmailVerificationClaim} from "./interfaces/IUserRepository";
import type {IUserApiKeyRepository} from "./interfaces/IUserApiKeyRepository";
import type {IUserLoginFailRepository} from "./interfaces/IUserLoginFailRepository";
import type {IUserSessionRepository} from "./interfaces/IUserSessionRepository";
import type {IUserPasswordHistoryRepository} from "./interfaces/IUserPasswordHistoryRepository";

import {RoleModel, RoleMongoSchema} from "./models/RoleModel.js";
import {TenantModel, TenantMongoSchema} from "./models/TenantModel.js";
import {UserModel, UserMongoSchema} from "./models/UserModel.js";
import {UserApiKeyModel, UserApiKeyMongoSchema} from "./models/UserApiKeyModel.js";
import {UserSessionModel,UserSessionMongoSchema} from "./models/UserSessionModel.js";
import {UserLoginFailModel,UserLoginFailMongoSchema} from "./models/UserLoginFailModel.js";
import {UserPasswordHistoryModel, UserPasswordHistoryMongoSchema} from "./models/UserPasswordHistoryModel.js";


import RoleMongoRepository from "./repository/mongo/RoleMongoRepository.js";
import TenantMongoRepository from "./repository/mongo/TenantMongoRepository.js";
import UserMongoRepository from "./repository/mongo/UserMongoRepository.js";
import UserApiKeyMongoRepository from "./repository/mongo/UserApiKeyMongoRepository.js";
import UserSessionMongoRepository from "./repository/mongo/UserSessionMongoRepository.js";
import UserLoginFailMongoRepository from "./repository/mongo/UserLoginFailMongoRepository.js";
import UserPasswordHistoryMongoRepository from "./repository/mongo/UserPasswordHistoryMongoRepository.js";

import RoleSqliteRepository from "./repository/sqlite/RoleSqliteRepository.js";
import TenantSqliteRepository from "./repository/sqlite/TenantSqliteRepository.js";
import UserSqliteRepository from "./repository/sqlite/UserSqliteRepository.js";
import UserApiKeySqliteRepository from "./repository/sqlite/UserApiKeySqliteRepository.js";
import UserLoginFailSqliteRepository from "./repository/sqlite/UserLoginFailSqliteRepository.js";
import UserSessionSqliteRepository from "./repository/sqlite/UserSessionSqliteRepository.js";
import UserPasswordHistorySqliteRepository from "./repository/sqlite/UserPasswordHistorySqliteRepository.js";


import {RolePermissions} from "./permissions/RolePermissions.js";
import {TenantPermissions} from "./permissions/TenantPermissions.js";
import {UserPermissions} from "./permissions/UserPermissions.js";
import {UserApiKeyPermissions} from "./permissions/UserApiKeyPermissions.js";
import {UserLoginFailPermissions} from "./permissions/UserLoginFailPermissions.js";
import {UserSessionPermissions} from "./permissions/UserSessionPermissions.js";

import {UserSchema, UserBaseSchema} from "./schemas/UserSchema.js";
import {TenantSchema,TenantBaseSchema} from "./schemas/TenantSchema.js";
import {RoleSchema, RoleBaseSchema} from "./schemas/RoleSchema.js";
import {UserApiKeySchema, UserApiKeyBaseSchema} from "./schemas/UserApiKeySchema.js";
import {UserLoginFailBaseSchema, UserLoginFailSchema} from "./schemas/UserLoginFailSchema.js";
import {UserSessionBaseSchema, UserSessionSchema} from "./schemas/UserSessionSchema.js";
import {defaultPasswordPolicy} from "./policies/defaultPasswordPolicy.js";
import {PasswordPolicySchema} from "./schemas/PasswordPolicySchema.js";


const graphqlMergeResult = await GraphqlMerge()
const identityTypeDefs = await graphqlMergeResult.typeDefs;
const identityResolvers = await graphqlMergeResult.resolvers;


export type {
    IRoleRepository,
    ITenantRepository,
    TenantDeleteGuard,
    IUserRepository,
    IEmailVerificationClaim,
    IUserApiKeyRepository,
    IUserLoginFailRepository,
    IUserSessionRepository,
    IUserPasswordHistoryRepository,
}

export {
    //Schemas
    UserSchema,
    UserBaseSchema,
    TenantSchema,
    TenantBaseSchema,
    RoleSchema,
    RoleBaseSchema,
    UserApiKeyBaseSchema,
    UserApiKeySchema,
    UserLoginFailBaseSchema,
    UserSessionBaseSchema,

    //Service
    UserService,
    UserVerificationService,
    RoleService,
    TenantService,
    UserApiKeyService,
    UserSessionService,
    UserLoginFailService,
    UserPasswordHistoryService,
    PasswordPolicyService,
    PasswordPolicyResolver,
    PermissionService,
    Rbac,

    //Factories
    UserServiceFactory,
    UserVerificationServiceFactory,
    RoleServiceFactory,
    TenantServiceFactory,
    UserApiKeyServiceFactory,
    UserSessionServiceFactory,
    UserLoginFailServiceFactory,
    UserPasswordHistoryServiceFactory,
    PasswordPolicyServiceFactory,

    //GQL
    identityTypeDefs,
    identityResolvers,

    //API REST
    UserRoutes,
    RoleRoutes,
    TenantRoutes,
    UserApiKeyRoutes,
    UserSessionRoutes,
    UserLoginFailRoutes,

    //Controllers
    UserController,
    RoleController,
    TenantController,
    UserApiKeyController,
    UserSessionController,
    UserLoginFailController,

    AuthUtils,

    //API MIDDLEWARE
    jwtMiddleware,
    rbacMiddleware,
    apiKeyMiddleware,

    //Permissions
    RolePermissions,
    TenantPermissions,
    UserPermissions,
    UserApiKeyPermissions,
    UserSessionPermissions,
    UserLoginFailPermissions,

    //Mongo Repositories
    RoleMongoRepository,
    TenantMongoRepository,
    UserMongoRepository,
    UserApiKeyMongoRepository,
    UserSessionMongoRepository,
    UserLoginFailMongoRepository,
    UserPasswordHistoryMongoRepository,

    //Mongo Models
    RoleModel,
    TenantModel,
    UserModel,
    UserApiKeyModel,
    UserSessionModel,
    UserLoginFailModel,
    UserPasswordHistoryModel,

    RoleMongoSchema,
    TenantMongoSchema,
    UserMongoSchema,
    UserApiKeyMongoSchema,
    UserSessionMongoSchema,
    UserLoginFailMongoSchema,
    UserPasswordHistoryMongoSchema,

    //Sqlite Repositories
    RoleSqliteRepository,
    TenantSqliteRepository,
    UserSqliteRepository,
    UserApiKeySqliteRepository,
    UserLoginFailSqliteRepository,
    UserSessionSqliteRepository,
    UserPasswordHistorySqliteRepository,

    //Config
    IdentityConfig,
    PasswordPolicyConfig,

    //Errors
    BadCredentialsError,
    defaultPasswordPolicy,
    PasswordPolicySchema,

    //Setup
    LoadIdentityConfigFromEnv,
    LoadPermissions,
    CreateOrUpdateRole,
    CreateUserIfNotExist,
    CreateTenantIfNotExist,
    RecoveryUserPassword,
    SetProjectPasswordPolicy
}

export {default as ExternalAuthFallbackError} from './errors/ExternalAuthFallbackError.js';
export {default as ExternalAuthUnavailableError} from './errors/ExternalAuthUnavailableError.js';
export {registerExternalAuthProvider} from './services/ExternalAuthProvider.js';
export type {AuthLogger, IExternalAuthProvider, IExternalIdentity, ILoginContext} from './services/ExternalAuthProvider.js';
export {LoginBodyRequestSchema, LoginBodyResponseSchema} from './schemas/LoginSchema.js';
export {graphQLLoginContext} from './utils/AuditLogin.js';
