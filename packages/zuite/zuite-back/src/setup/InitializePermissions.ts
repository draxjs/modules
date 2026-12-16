import {LoadPermissions} from "@drax/identity-back";
import {
    UserPermissions,
    RolePermissions,
    TenantPermissions,
    UserApiKeyPermissions,
    UserSessionPermissions,
    UserLoginFailPermissions
} from "@drax/identity-back";
import {MediaPermissions, FilePermissions} from "@drax/media-back";
import {DynamicEntityPermissions, DynamicEntityRecordPermissions} from "@drax/dynamic-back";
import {DashboardPermissions} from "@drax/dashboard-back";
import {AuditPermissions} from "@drax/audit-back";
import {SettingPermissions} from "@drax/settings-back";
import {RecoveryPermissions} from "@drax/recovery-back";
import {AILogPermissions, AIPermissions, AgentPermissions, AgentSessionPermissions, TTSPermissions, TTSVoicePermissions} from "@drax/ai-back";
import {CrudSavedQueryPermissions} from "@drax/crud-back";
import {PersonPermissions} from "../modules/people/permissions/PersonPermissions.js";
import {CountryPermissions} from "../modules/people/permissions/CountryPermissions.js";
import {LanguagePermissions} from "../modules/people/permissions/LanguagePermissions.js";
import {CovenantPermissions} from "../modules/collections/permissions/CovenantPermissions.js";
import {GroupZonePermissions} from "../modules/collections/permissions/GroupZonePermissions.js";


function InitializePermissions() {


    //Merge All Permissions
    const permissions = [
        ...Object.values(UserPermissions),
        ...Object.values(RolePermissions),
        ...Object.values(TenantPermissions),
        ...Object.values(UserApiKeyPermissions),
        ...Object.values(UserSessionPermissions),
        ...Object.values(UserLoginFailPermissions),
        ...Object.values(MediaPermissions),
        ...Object.values(FilePermissions),
        ...Object.values(SettingPermissions),
        ...Object.values(RecoveryPermissions),
        ...Object.values(PersonPermissions),
        ...Object.values(CountryPermissions),
        ...Object.values(LanguagePermissions),
        ...Object.values(CovenantPermissions),
        ...Object.values(GroupZonePermissions),
        ...Object.values(DynamicEntityPermissions),
        DynamicEntityRecordPermissions.View,
        DynamicEntityRecordPermissions.Create,
        DynamicEntityRecordPermissions.Update,
        DynamicEntityRecordPermissions.Delete,
        DynamicEntityRecordPermissions.DeleteAll,
        ...Object.values(DashboardPermissions),
        ...Object.values(AuditPermissions),
        ...Object.values(AILogPermissions),
        ...Object.values(AIPermissions),
        ...Object.values(AgentPermissions),
        ...Object.values(TTSPermissions),
        ...Object.values(TTSVoicePermissions),
        ...Object.values(AgentSessionPermissions),
        ...Object.values(CrudSavedQueryPermissions),
    ]

    //Load All Permissions
    LoadPermissions(permissions)
}

export default InitializePermissions

export {InitializePermissions}
