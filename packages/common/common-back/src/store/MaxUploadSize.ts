import CommonConfig from "../config/CommonConfig.js";
import DraxConfig from "../config/DraxConfig.js";

const DEFAULT_MAX_UPLOAD_SIZE = 5 * 1024 * 1024

/** Upload limit in bytes: DRAX_MAX_UPLOAD_SIZE, or 5 MB if it is missing or not a number. */
function maxUploadSize(): number {
    return DraxConfig.getOrLoad(CommonConfig.MaxUploadSize, 'number') ?? DEFAULT_MAX_UPLOAD_SIZE
}

/**
 * Options for request.file(). @fastify/multipart truncates at its own limit (1 MB by default) without failing,
 * so it must let one extra byte through for StoreManager to detect and reject the excess.
 */
function multipartUploadOptions(): {limits: {fileSize: number}} {
    return {limits: {fileSize: maxUploadSize() + 1}}
}

export {DEFAULT_MAX_UPLOAD_SIZE, maxUploadSize, multipartUploadOptions}
