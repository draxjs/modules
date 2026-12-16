import {CreateUserIfNotExist, CreateOrUpdateRole} from "@drax/identity-back";
import rootUser from "./data/users/root-user.js";
import SuperAdminRole from "./data/roles/super-admin-role.js";

async function CreateRootUserAndAdminRole(){
    await CreateOrUpdateRole(SuperAdminRole)
    await CreateUserIfNotExist(rootUser)
}

export default CreateRootUserAndAdminRole

export {
    CreateRootUserAndAdminRole
}
