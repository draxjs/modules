import FileServiceFactory from "../factory/services/FileServiceFactory.js";
import {AbstractFastifyController, CustomRequest} from "@drax/crud-back";
import FilePermissions from "../permissions/FilePermissions.js";
import type {IFile, IFileBase} from "../interfaces/IFile";
import type {IDraxFieldFilter} from "@drax/crud-share";
import type {IRbac} from "@drax/identity-share";
import {BadRequestError} from "@drax/common-back";
import {toStoragePath} from "../utils/StoragePath.js";

class FileController extends AbstractFastifyController<IFile, IFileBase, IFileBase>   {

    constructor() {
        super(FileServiceFactory.instance, FilePermissions)
        this.tenantField = "tenant";
        this.userField = "createdBy.id";

        this.tenantFilter = true;
        this.tenantSetter = true;
        this.tenantAssert = true;

        this.userFilter = true;
        this.userSetter = true;
        this.userAssert = true;
    }

    //Public files are visible to every user of the tenant; only their owner can change them
    protected applyUserFilter(filters: IDraxFieldFilter[], rbac: IRbac) {
        if (rbac.hasSomePermission([FilePermissions.ViewAll]) || !rbac.userId) {
            return
        }
        //"$" is not allowed in request filters, so none can join this group
        const orGroup = "$visible"
        filters.push(
            {field: this.userField, operator: 'eq', value: rbac.userId, orGroup},
            {field: 'isPublic', operator: 'eq', value: true, orGroup},
        )
    }

    protected assertUserRead(item: IFile, rbac: IRbac) {
        if (!item.isPublic) {
            this.assertUser(item, rbac)
        }
    }

    async preCreate(request: CustomRequest, payload: any): Promise<IFileBase> {
        const storagePath = payload.relativePath && toStoragePath(String(payload.relativePath));
        if (storagePath) {
            //Deleting a record deletes its file, so two records cannot share one
            if (await this.service.findOneBy('relativePath', storagePath)) {
                throw new BadRequestError("File already registered");
            }
            payload.relativePath = storagePath;
        }
        return payload
    }

    async preUpdate(request: CustomRequest, payload: any): Promise<IFileBase> {
        return this.protectFields(request, payload)
    }

    async preUpdatePartial(request: CustomRequest, payload: any): Promise<IFileBase> {
        return this.protectFields(request, payload)
    }

    protected protectFields(request: CustomRequest, payload: any): IFileBase {
        delete payload.relativePath;
        delete payload.absolutePath;
        delete payload.filename;
        delete payload.createdBy;

        payload.updatedBy = {
            id: request.rbac.userId,
            username: request.rbac.username,
        }

        return payload
    }
}

export default FileController;
export {
    FileController
}
