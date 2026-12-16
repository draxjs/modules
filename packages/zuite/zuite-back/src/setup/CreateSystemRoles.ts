import {CreateOrUpdateRole} from "@drax/identity-back";
import adminRole from "./data/roles/admin-role.js";
import supervisorRole from "./data/roles/supervisor-role.js";
import operatorRole from "./data/roles/operator-role.js";

async function CreateSystemRoles(){
    await CreateOrUpdateRole(operatorRole)
    await CreateOrUpdateRole(supervisorRole)
    await CreateOrUpdateRole(adminRole)
}

export default CreateSystemRoles

export {
    CreateSystemRoles
}
