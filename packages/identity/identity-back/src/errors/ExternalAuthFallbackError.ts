import BadCredentialsError from './BadCredentialsError.js';
import ExternalAuthUnavailableError from './ExternalAuthUnavailableError.js';

// The only errors for which a provider may request a local check, before authentication.
export default class ExternalAuthFallbackError extends Error {
    constructor(readonly reason: 'not-found' | 'unavailable',
                readonly failure: BadCredentialsError | ExternalAuthUnavailableError, cause: unknown) {
        super(failure.message);
        this.name = new.target.name;
        Object.defineProperty(this, 'cause', {value: cause});
    }

    get statusCode() {
        return this.failure.statusCode;
    }
}
