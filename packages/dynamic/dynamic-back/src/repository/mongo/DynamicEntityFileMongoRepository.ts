import {pipeline} from 'node:stream/promises';
import type {Readable} from 'node:stream';
import {mongoose, NotFoundError} from '@drax/common-back';
import {objectIdPattern} from '@drax/dynamic-share';
import type {Connection} from 'mongoose';

const lifetime = 24 * 60 * 60 * 1000;
const purgeBatch = 100;

export class DynamicEntityFileMongoRepository {
    private bucket: InstanceType<typeof mongoose.mongo.GridFSBucket>;

    constructor(connection: Connection, private entity: string, private tenant: mongoose.Types.ObjectId | null) {
        this.bucket = new mongoose.mongo.GridFSBucket(connection.db, {bucketName: 'DynamicEntityFile'});
    }

    private expiration() {
        return new Date(Date.now() - lifetime);
    }

    private async remove(filter: Record<string, unknown>, limit = 0) {
        for await (const {_id} of this.bucket.find(filter).limit(limit)) {
            // Another request can remove the same file first.
            await this.bucket.delete(_id).catch(error => {
                if (!/^File not found/.test(error.message)) throw error;
            });
        }
    }

    deleteAll() {
        return this.remove({'metadata.entity': this.entity, 'metadata.tenant': this.tenant});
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
        await this.remove({uploadDate: {$lt: this.expiration()}}, purgeBatch)
            .catch(error => console.error('DynamicEntityFile purge error', error));
        return upload.id.toHexString();
    }

    async read(id: string, allowed: ('export' | 'import')[]) {
        if (!objectIdPattern.test(id)) throw new NotFoundError();
        const [file] = await this.bucket.find({
            _id: new mongoose.Types.ObjectId(id),
            'metadata.entity': this.entity,
            'metadata.tenant': this.tenant,
            'metadata.kind': {$in: allowed},
            uploadDate: {$gte: this.expiration()},
        }).limit(1).toArray();
        if (!file) throw new NotFoundError();
        return {fileName: file.filename, stream: this.bucket.openDownloadStream(file._id)};
    }
}
