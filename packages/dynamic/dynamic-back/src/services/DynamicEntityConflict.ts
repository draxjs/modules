import {BadRequestError} from '@drax/common-back';

export class DynamicEntityConflict extends BadRequestError {
    constructor(message: string) {
        super(message, 'dynamicentity.conflict');
        this.name = 'DynamicEntityConflict';
    }

    get statusCode() { return 409; }
}
