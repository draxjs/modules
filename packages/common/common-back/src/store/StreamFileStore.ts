import { Readable } from 'stream';
import { pipeline } from 'stream/promises'
import {StreamSizeValidator} from './StreamSizeValidator.js';
import {DEFAULT_MAX_UPLOAD_SIZE} from './MaxUploadSize.js';
import fs from "fs";
import {unlink} from "node:fs/promises";

async function StreamFileStore(fileStream: Readable, maxSize:number = DEFAULT_MAX_UPLOAD_SIZE, destination: string): Promise<{bytesWritten: number}>  {

    try{
        const writable = fs.createWriteStream(destination)
        const transform = new StreamSizeValidator(maxSize)
        await pipeline(fileStream, transform, writable)
        return {
            bytesWritten: writable.bytesWritten
        }
    }catch (e){
        console.error(e)
        //A failed upload must not leave a partial file on disk
        await unlink(destination).catch(() => undefined)
        throw e
    }


}

export {StreamFileStore}
export default StreamFileStore
