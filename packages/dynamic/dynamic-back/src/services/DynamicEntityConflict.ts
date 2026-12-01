import {BadRequestError} from '@drax/common-back';

export class DynamicEntityConflict extends BadRequestError {
    constructor(message: string, private fieldError?: {field: string; reason: string}) {
        super(message, 'dynamicentity.conflict');
        this.name = 'DynamicEntityConflict';
    }

    get statusCode() { return 409; }

    get body() {
        return this.fieldError ? {...super.body, inputErrors: [this.fieldError]} : super.body;
    }
}
