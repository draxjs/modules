import {BadRequestError} from "../errors/BadRequestError.js";

/**
 * Returns a field name safe to concatenate in a query: names come from the request and cannot be bound as params.
 * Nested fields such as createdBy.id live inside a JSON column, so they are read with json_extract.
 */
function sqlField(field: string): string {
    if (!/^[A-Za-z_]\w*(\.\w+)*$/.test(field)) {
        throw new BadRequestError("Invalid field name")
    }
    const [column, ...path] = field.split('.')
    return path.length > 0 ? `json_extract(${column}, '$.${path.join('.')}')` : column
}

export default sqlField;
export {sqlField}
