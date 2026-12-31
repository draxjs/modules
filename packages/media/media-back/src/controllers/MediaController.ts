import {
    BadRequestError,
    CommonController,
    multipartUploadOptions,
} from "@drax/common-back";
import {MediaPermissions} from "../permissions/MediaPermissions.js";
import {FilePermissions} from "../permissions/FilePermissions.js";
import {MediaService} from "../services/MediaService.js";

import type {IFile} from "../interfaces/IFile";
import type {IRbac} from "@drax/identity-share";

class MediaController extends CommonController {
    protected mediaService: MediaService;

    constructor() {
        super()
        this.mediaService = new MediaService()
    }

    async uploadFile(request: any, reply: any) {
        try {
            request.rbac.assertPermission(MediaPermissions.UploadFile)

            const createdBy = {
                id: request.rbac.userId,
                username: request.rbac.username,
            }

            const dir = request.params.dir
            const data = request.isMultipart() ? await request.file(multipartUploadOptions()) : undefined
            if (!data) {
                throw new BadRequestError("File is required")
            }
            const storedFile = await this.mediaService.saveFile({
                dir,
                file: {
                    filename: data.filename,
                    fileStream: data.file,
                    mimetype: data.mimetype,
                    encoding: data.encoding,
                },
                createdBy,
                tenant: request.rbac.tenantId,
            })

            let theFile = {
                filename: storedFile.filename,
                filepath: storedFile.relativePath,
                size: storedFile.size,
                mimetype: storedFile.mimetype,
                url: storedFile.url,
            }

            return theFile
        } catch (e) {
            return this.replyError(e, reply)
        }

    }

    async downloadFile(request, reply) {
        try {

            const dir = request.params.dir
            const year = request.params.year
            const month = request.params.month
            const filename = request.params.filename
            const file = await this.mediaService.getFile({dir, year, month, filename})
            return reply.sendFile(file.filename, file.fileDir)
        } catch (e) {
            return this.replyError(e, reply)
        }

    }

    async deleteFile(request: any, reply: any) {
        try {
            request.rbac.assertPermission(MediaPermissions.DeleteFile)

            const dir = request.params.dir
            const year = request.params.year
            const month = request.params.month
            const filename = request.params.filename
            const deleteMetadata = request.query?.deleteMetadata === undefined
                ? undefined
                : !["false", "0", "no"].includes(String(request.query.deleteMetadata).toLowerCase())

            this.assertOwnerAndTenant(
                await this.mediaService.findMetadata({dir, year, month, filename}),
                request.rbac
            )

            const result = await this.mediaService.deleteFile({
                dir,
                year,
                month,
                filename,
                deleteMetadata,
            })

            return reply.send(result)
        } catch (e) {
            return this.replyError(e, reply)
        }
    }

    protected assertOwnerAndTenant(file: IFile | null, rbac: IRbac): void {
        if (file?.createdBy?.id && !rbac.hasSomePermission([FilePermissions.DeleteAll])) {
            rbac.assertUserId(file.createdBy.id.toString())
        }
        if (file?.tenant && rbac.hasTenant) {
            rbac.assertTenantId((file.tenant._id ?? file.tenant).toString())
        }
    }

}

export default MediaController
export {MediaController}
