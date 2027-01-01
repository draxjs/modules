import {ValidationError} from "../errors/ValidationError.js";
import {NotFoundError} from "../errors/NotFoundError.js";
import {BadRequestError} from "../errors/BadRequestError.js";
import {UnauthorizedError} from "../errors/UnauthorizedError.js";
import {ForbiddenError} from "../errors/ForbiddenError.js";
import {MethodNotAllowedError} from "../errors/MethodNotAllowedError.js";
import {InvalidIdError} from "../errors/InvalidIdError.js";
import {SecuritySensitiveError} from "../errors/SecuritySensitiveError.js";
import {UploadFileError} from "../errors/UploadFileError.js";
import {LimitError} from "../errors/LimitError.js";
import UniqueError from "../errors/UniqueError.js";
import {InternalServerError} from "../errors/InternalServerError.js";


class CommonController{


    handleError(e: unknown, reply: any) {
        console.error(e);

        if (
            e instanceof ValidationError ||
            e instanceof NotFoundError ||
            e instanceof BadRequestError ||
            e instanceof UnauthorizedError ||
            e instanceof ForbiddenError ||
            e instanceof MethodNotAllowedError ||
            e instanceof InvalidIdError ||
            e instanceof SecuritySensitiveError ||
            e instanceof UploadFileError ||
            e instanceof LimitError ||
            e instanceof UniqueError
        ) {
            reply.status(e.statusCode).send(e.body);
        } else {
            const serverError = new InternalServerError()
            reply.statusCode = serverError.statusCode
            reply.status(500).send(serverError.body);
        }
    }

    //Devolver reply evita que Fastify responda dos veces cuando hay un hook onSend asincrónico
    protected replyError(e: unknown, reply: any): any {
        this.handleError(e, reply)
        return reply
    }


}

export default CommonController;
export {CommonController}
