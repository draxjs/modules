import {test, expect, afterAll} from 'vitest';
import assert from 'node:assert/strict';
import fs from 'fs';
import type {IUploadFile} from "../../../../common/common-back/src/interfaces/IUploadFile";
import {join} from "path";
import UploadFileError from "../../../../common/common-back/src/errors/UploadFileError";
import StoreManager from "../../../../common/common-back/src/store/StoreManager";
import * as path from "path";
import {fileURLToPath} from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));


afterAll(() => fs.rmSync(join(__dirname, '..', 'store-manager'), {recursive: true, force: true}));

async function simulateUploadFileStream(): Promise<IUploadFile> {
    const path = join(__dirname, '..', 'data', 'test.jpg');
    const file: IUploadFile = {
        filename: 'test.jpg',
        fileStream: fs.createReadStream(path),
        mimetype: 'image/jpeg'
    }
    return file
}

async function simulateUploadFile(): Promise<IUploadFile> {
    const path = join(__dirname, '..', 'data', 'test.jpg');
    const file: IUploadFile = {
        filename: 'test.jpg',
        file: fs.createReadStream(path),
        mimetype: 'image/jpeg'
    }
    return file
}


test('StoreManager saveFile max size exceeded', async () => {
    const file = await simulateUploadFile();
    const destinationPath = join(__dirname, '..', 'store-manager');

    await assert.rejects(
        async () => {
            await StoreManager.saveFile(file, destinationPath, {maxSize: 5000})
        },
        (error) => {
            assert(error instanceof UploadFileError, 'Expected error to be instance of UploadFileError');
            return true;
        }
    )
})


test('StoreManager saveFile fileStream', async () => {

    const file = await simulateUploadFileStream();
    const destinationPath = join(__dirname, '..', 'store-manager');
    const fileSaveResult  = await StoreManager.saveFile(file, destinationPath, {maxSize: 80000})
    expect(fileSaveResult.mimetype).toBe(file.mimetype)
    expect(fileSaveResult.filename).toBeTruthy()

})

test('StoreManager saveFile file', async () => {

    const file = await simulateUploadFile();
    const destinationPath = join(__dirname, '..', 'store-manager');
    const fileSaveResult  = await StoreManager.saveFile(file, destinationPath, {maxSize: 80000})
    expect(fileSaveResult.mimetype).toBe(file.mimetype)
    expect(fileSaveResult.filename).toBeTruthy()

})


test('StoreManager saveFile keeps the file inside the destination', async () => {
    const file = {...await simulateUploadFile(), filename: '../../a b\\c.jpg'};
    const destinationPath = join(__dirname, '..', 'store-manager');
    const result = await StoreManager.saveFile(file, destinationPath, {maxSize: 80000})
    expect(result.filename).toMatch(/^[0-9a-f]{16}-\.\.-\.\.-a-b-c\.jpg$/)
    expect(path.dirname(result.path)).toBe(destinationPath)
})
