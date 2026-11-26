import {DraxConfig, CommonConfig, MongooseConector, LoadCommonConfigFromEnv, COMMON} from "@drax/common-back";
import {
    LoadIdentityConfigFromEnv,
    SetProjectPasswordPolicy,
    TenantServiceFactory
} from "@drax/identity-back";
import InitializePermissions from "./InitializePermissions.js";
import InitializeSettings from "./InitializeSettings.js";
import CreateRootUserAndAdminRole from "./CreateRootUserAndAdminRole.js";
import CreateSystemRoles from "./CreateSystemRoles.js";
import InitializeAudit from "./InitializeAudit.js";
import {projectPasswordPolicy} from "./data/policies/PasswordPolicy.js";
import {projectTenantDeleteGuard} from "./data/policies/TenantDeleteGuard.js";
import {initializeAgent} from "./InitializeAgent.js";
import {SetupLdap} from '@drax/ldap-back';


async function SetupDrax(){

    //Load Identity Drax Config from enviroment variables
    LoadCommonConfigFromEnv()
    LoadIdentityConfigFromEnv()

    //Setup MongoDB connection if needed
    if(DraxConfig.getOrLoad(CommonConfig.DbEngine) === COMMON.DB_ENGINES.MONGODB){
        console.log('Connecting to MongoDB...')
        const mongooseUri = DraxConfig.getOrLoad(CommonConfig.MongoDbUri)
        const mongooseConector = new MongooseConector(mongooseUri)
        await mongooseConector.connect()
    }

    await SetupLdap()

    //Setup Permissions
    InitializePermissions()

    //Set a custom project password policy
    SetProjectPasswordPolicy(projectPasswordPolicy)
    TenantServiceFactory().setDeleteGuard(projectTenantDeleteGuard)

    //Setup Audit
    InitializeAudit()

    //Setup Settings
    await InitializeSettings()

    //Create Root User and Admin Role
    await CreateRootUserAndAdminRole()

    await CreateSystemRoles()

    await initializeAgent({router: true})
}

export default SetupDrax
export {SetupDrax}
