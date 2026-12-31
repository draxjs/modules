import {
    BadRequestError,
    CommonConfig,
    DraxConfig,
    NotFoundError,
    StoreManager,
} from "@drax/common-back";
import type {IUploadFile, IUploadFileResult} from "@drax/common-back";
import {join, resolve} from "node:path";
import {access} from "node:fs/promises";
import {FileServiceFactory} from "../factory/services/FileServiceFactory.js";
import type {IFile} from "../interfaces/IFile";
import {storageBaseDir, toStoragePath} from "../utils/StoragePath.js";

interface IMediaCreatedBy {
    id: string;
    username: string;
}

interface IMediaSaveFileParams {
    dir: string;
    file: IUploadFile;
    createdBy?: IMediaCreatedBy;
    tenant?: string;
    date?: Date;
}

interface IMediaSaveFileResult extends IUploadFileResult {
    fileDir: string;
    relativePath: string;
    absolutePath: string;
    extension: string;
    type: string;
    url: string;
}

interface IMediaFileLocation {
    dir: string;
    year: string;
    month: string;
    filename: string;
}

interface IMediaGetFileParams extends IMediaFileLocation {
    registerHit?: boolean;
}

interface IMediaGetFileResult {
    dir: string;
    year: string;
    month: string;
    filename: string;
    fileDir: string;
    relativePath: string;
    absolutePath: string;
}

interface IMediaDeleteFileParams extends IMediaFileLocation {
    deleteMetadata?: boolean;
}

interface IMediaDeleteFileResult {
    dir: string;
    year: string;
    month: string;
    filename: string;
    fileDir: string;
    relativePath: string;
    absolutePath: string;
    deleted: boolean;
    metadataDeleted: boolean;
}

interface IMediaDeleteFileByRelativePathParams {
    relativePath: string;
    deleteMetadata?: boolean;
}

interface IMediaDeleteFileByRelativePathResult {
    relativePath: string;
    absolutePath: string;
    deleted: boolean;
    metadataDeleted: boolean;
}

class MediaService {
    protected getBaseFileDir(): string {
        return storageBaseDir();
    }

    protected getBaseUrl(): string {
        return DraxConfig.getOrLoad(CommonConfig.BaseUrl)
            ? DraxConfig.get(CommonConfig.BaseUrl).replace(/\/$/, "")
            : "";
    }

    validateDir(dir: string): boolean {
        const dirRegExp = /^[a-zA-Z0-9_-]+$/;
        return !!dir && dirRegExp.test(dir);
    }

    validateYear(year: string): boolean {
        return /^[0-9]{4}$/.test(year);
    }

    validateMonth(month: string): boolean {
        return /^[0-9]{2}$/.test(month);
    }

    validateFilename(filename: string): boolean {
        return !!filename && filename !== "." && filename !== ".." && !/[/\\\0]/.test(filename);
    }

    protected assertDir(dir: string): void {
        if (!this.validateDir(dir)) {
            throw new BadRequestError("Invalid directory name");
        }
    }

    protected assertYear(year: string): void {
        if (!this.validateYear(year)) {
            throw new BadRequestError("Invalid year");
        }
    }

    protected assertMonth(month: string): void {
        if (!this.validateMonth(month)) {
            throw new BadRequestError("Invalid month");
        }
    }

    protected assertFilename(filename: string): void {
        if (!this.validateFilename(filename)) {
            throw new BadRequestError("Invalid filename");
        }
    }

    protected resolveFile({dir, year, month, filename}: IMediaFileLocation) {
        this.assertDir(dir);
        this.assertYear(year);
        this.assertMonth(month);
        this.assertFilename(filename);

        const fileDir = join(this.getBaseFileDir(), dir, year, month);
        const relativePath = join(fileDir, filename);
        return {fileDir, relativePath, absolutePath: resolve(process.cwd(), relativePath)};
    }

    /** Returns the record of a stored file, or null if it has none. */
    async findMetadata(location: IMediaFileLocation): Promise<IFile | null> {
        const {relativePath} = this.resolveFile(location);
        return this.isMetadataEnabled()
            ? await FileServiceFactory.instance.findOneBy("relativePath", relativePath)
            : null;
    }

    protected isMetadataEnabled(): boolean {
        return process.env.DRAX_FILE_METADATA
            ? /true|yes|enable/i.test(process.env.DRAX_FILE_METADATA)
            : true;
    }

    protected buildDatePathParts(date: Date): {year: string; month: string} {
        return {
            year: date.getFullYear().toString(),
            month: (date.getMonth() + 1).toString().padStart(2, "0"),
        };
    }

    async saveFile(params: IMediaSaveFileParams): Promise<IMediaSaveFileResult> {
        const {dir, file, createdBy, tenant, date = new Date()} = params;

        this.assertDir(dir);

        const {year, month} = this.buildDatePathParts(date);
        const fileDir = join(this.getBaseFileDir(), dir, year, month);
        const storedFile = await StoreManager.saveFile(file, fileDir);
        const relativePath = storedFile.path;
        const absolutePath = resolve(process.cwd(), relativePath);
        const extension = StoreManager.getExtension(storedFile.filename);
        const url = `${this.getBaseUrl()}/api/file/${dir}/${year}/${month}/${storedFile.filename}`;
        const type = storedFile.mimetype?.split("/")[0] || "";

        if (this.isMetadataEnabled()) {
            try {
                await FileServiceFactory.instance.registerUploadedFile({
                    filename: storedFile.filename,
                    relativePath,
                    absolutePath,
                    size: storedFile.size,
                    mimetype: storedFile.mimetype || file.mimetype,
                    encoding: storedFile.encoding || file.encoding || "",
                    extension,
                    type,
                    lastAccess: new Date(),
                    ttlSeconds: 0,
                    hits: 0,
                    url,
                    createdBy,
                    tenant,
                });
            } catch (e) {
                await StoreManager.deleteFile(fileDir, storedFile.filename).catch(() => undefined);
                throw e;
            }
        }

        return {
            ...storedFile,
            fileDir,
            relativePath,
            absolutePath,
            extension,
            type,
            url,
        };
    }

    async getFile(params: IMediaGetFileParams): Promise<IMediaGetFileResult> {
        const {dir, year, month, filename, registerHit = true} = params;

        const {fileDir, relativePath, absolutePath} = this.resolveFile(params);

        try {
            await access(absolutePath);
        } catch {
            throw new NotFoundError("File not found");
        }

        if (registerHit && this.isMetadataEnabled()) {
            await FileServiceFactory.instance.registerDownloadHit(relativePath);
        }

        return {
            dir,
            year,
            month,
            filename,
            fileDir,
            relativePath,
            absolutePath,
        };
    }

    async deleteFile(params: IMediaDeleteFileParams): Promise<IMediaDeleteFileResult> {
        const {dir, year, month, filename, deleteMetadata = true} = params;

        const {fileDir, relativePath, absolutePath} = this.resolveFile(params);
        const metadataDeleted = await this.deleteStoredFile(relativePath, deleteMetadata);

        return {
            dir,
            year,
            month,
            filename,
            fileDir,
            relativePath,
            absolutePath,
            deleted: true,
            metadataDeleted,
        };
    }

    async deleteFileByRelativePath(params: IMediaDeleteFileByRelativePathParams): Promise<IMediaDeleteFileByRelativePathResult> {
        const {deleteMetadata = true} = params;
        const relativePath = toStoragePath(params.relativePath, this.getBaseFileDir());
        if (!relativePath) {
            throw new BadRequestError("Invalid file path");
        }
        const metadataDeleted = await this.deleteStoredFile(relativePath, deleteMetadata);

        return {
            relativePath,
            absolutePath: resolve(process.cwd(), relativePath),
            deleted: true,
            metadataDeleted,
        };
    }

    /** Deletes the physical file and, if requested, its record. Returns whether a record was deleted. */
    protected async deleteStoredFile(relativePath: string, deleteMetadata: boolean): Promise<boolean> {
        const file = deleteMetadata && this.isMetadataEnabled()
            ? await FileServiceFactory.instance.findOneBy("relativePath", relativePath)
            : null;

        if (file) {
            await FileServiceFactory.instance.delete(file._id);
        }

        await StoreManager.deleteFilepath(relativePath);

        return !!file;
    }
}

export default MediaService;
export {
    MediaService,
};
export type {
    IMediaCreatedBy,
    IMediaSaveFileParams,
    IMediaSaveFileResult,
    IMediaFileLocation,
    IMediaGetFileParams,
    IMediaGetFileResult,
    IMediaDeleteFileParams,
    IMediaDeleteFileResult,
    IMediaDeleteFileByRelativePathParams,
    IMediaDeleteFileByRelativePathResult,
};
