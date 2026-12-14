import {ValidationError} from '@drax/common-back';
import type {ZodType} from 'zod';

export function parseDynamicSchema<T>(schema: ZodType<T>, input: unknown, params?: Parameters<ZodType<T>['safeParse']>[1]): T {
    const result = schema.safeParse(input, params);
    if (!result.success) {
        throw new ValidationError(result.error.issues.map(issue => ({
            field: issue.path.join('.'), reason: issue.message,
        })));
    }
    return result.data;
}
