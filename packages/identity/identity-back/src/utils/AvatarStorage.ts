import {join} from "path";
import {CommonConfig, DraxConfig} from "@drax/common-back";
import IdentityConfig from "../config/IdentityConfig.js";

/** Directory used both to store and to serve avatars. */
function avatarDir(): string {
    return join(
        DraxConfig.getOrLoad(CommonConfig.FileDir) || 'files',
        DraxConfig.getOrLoad(IdentityConfig.AvatarDir) || 'avatar'
    )
}

function avatarUrl(filename: string): string {
    const baseUrl = DraxConfig.getOrLoad(CommonConfig.BaseUrl)?.replace(/\/$/, '') ?? ''
    return `${baseUrl}/api/users/avatar/${filename}`
}

export {avatarDir, avatarUrl}
