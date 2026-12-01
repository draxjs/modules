import {pipeline} from 'node:stream/promises';
import type {Readable} from 'node:stream';
import {mongoose, NotFoundError} from '@drax/common-back';
import {objectIdPattern} from '@drax/dynamic-share';
import type {Connection} from 'mongoose';

export class DynamicEntityFileMongoRepository {
    private bucket: InstanceType<typeof mongoose.mongo.GridFSBucket>;

    constructor(connection: Connection, private entity: string, private tenant: mongoose.Types.ObjectId | null) {
        this.bucket = new mongoose.mongo.GridFSBucket(connection.db, {bucketName: 'DynamicEntityFile'});
    }

    async write(fileName: string, kind: 'export' | 'import', content: Readable) {
        const upload = this.bucket.openUploadStream(fileName, {metadata: {
            entity: this.entity, tenant: this.tenant, kind,
        }});
        try {
            await pipeline(content, upload);
        } catch (error) {
            await this.bucket.delete(upload.id).catch(() => undefined);
            throw error;
        }
        return upload.id.toHexString();
    }

    async read(id: string, allowed: ('export' | 'import')[]) {
        if (!objectIdPattern.test(id)) throw new NotFoundError();
        const [file] = await this.bucket.find({
            _id: new mongoose.Types.ObjectId(id),
            'metadata.entity': this.entity,
            'metadata.tenant': this.tenant,
            'metadata.kind': {$in: allowed},
        }).limit(1).toArray();
        if (!file) throw new NotFoundError();
        return {fileName: file.filename, stream: this.bucket.openDownloadStream(file._id)};
    }
}
