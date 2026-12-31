import {isAbsolute, join, relative, resolve, sep} from "node:path";
import {CommonConfig, DraxConfig} from "@drax/common-back";

function storageBaseDir(): string {
    return DraxConfig.getOrLoad(CommonConfig.FileDir) || "files";
}

/** Returns the path as uploads store it, or null if it is outside the storage directory. */
function toStoragePath(path: string, baseDir: string = storageBaseDir()): string | null {
    const inner = relative(resolve(baseDir), resolve(path));
    if (!inner || inner === ".." || inner.startsWith(`..${sep}`) || isAbsolute(inner)) {
        return null;
    }
    return join(baseDir, inner);
}

export {storageBaseDir, toStoragePath}
