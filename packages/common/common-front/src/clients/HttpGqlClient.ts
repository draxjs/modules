import type {IGqlClient, IGqlOptions} from "../interfaces/IGqlClient";
import type {IHttpHeader} from "../interfaces/IHttpClient";
import HttpStatusError from "../errors/http/HttpStatusError";
import GqlError from "../errors/gql/GqlError";
import GqlMultiError from "../errors/gql/GqlMultiError";
import type {IGqlError} from "../interfaces/IGqlError";
import ClientError from "../errors/ClientError";
import ServerError from "../errors/ServerError";
import NetworkError from "../errors/NetworkError";
import UnknownError from "../errors/UnknownError";

class HttpGqlClient implements IGqlClient {

  url: string;
  baseHeaders: IHttpHeader;
  private timeout: number;

  constructor(url: string = '/graphql', baseHeaders: IHttpHeader = {'content-type': 'application/json'}, timeout: number = 10000) {
    this.url = url;
    this.baseHeaders = baseHeaders;
    this.timeout = timeout;
  }

  setTimeout(timeout: number): void {
    this.timeout = timeout;
  }

  addHeader(name: string, value: string): void {
    this.baseHeaders[name] = value;
  }

  removeHeader(name: string): void {
    delete this.baseHeaders[name];
  }

  private resolveTimeout(options?: IGqlOptions): number {
    return options?.timeout ?? this.timeout;
  }

  errorHandler(error: Error): Error {

    if (error instanceof GqlError) {
      return new ClientError(error)
    }else if (error instanceof GqlMultiError) {
      return error
    } else if (error instanceof HttpStatusError) {
      return new ServerError(error)
    } else if (error.name === 'AbortError') {
      return new ServerError(error)
    } else if (error.name === 'TypeError') {
      return new NetworkError(error)
    } else {
      return new UnknownError(error);
    }
  }

  async exec( query: string, variables: object, options: IGqlOptions): Promise<object> {
    const controller = new AbortController();
    const timeout = this.resolveTimeout(options);
    const timeoutId = setTimeout(() => controller.abort(), timeout);
    try {
      const url = this.url;
      const headers: IHttpHeader = {...this.baseHeaders, ...options?.headers};
      const data = {query, variables}
      const response = await fetch(url, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(data),
        signal: controller.signal,
      });

      if (!response.ok) {
        const body: string = await response.json();
        throw new HttpStatusError(response.status, body);
      }

      const result = await response.json();

      if (result.errors) {
        const gqlErrors: Array<IGqlError> = result.errors
        if (result.errors.length === 1) {
          const gqlError = gqlErrors[0]
          if (gqlError) {
            throw new GqlError(gqlError)
          }
        } else if (result.errors.length > 1) {
          throw new GqlMultiError(gqlErrors.map(e => new GqlError(e)))
        }
      }
      return result.data
    } catch (error) {
      throw this.errorHandler(error as Error)
    } finally {
      clearTimeout(timeoutId);
    }
  }


  async query( query: string, variables: object, options: IGqlOptions): Promise<object> {
    return this.exec( query, variables, options)
  }

  async mutation( query: string, variables: object, options: IGqlOptions): Promise<object> {
    return this.exec( query, variables, options)
  }

  async upload(data: FormData, options: IGqlOptions): Promise<object> {
    const controller = new AbortController();
    const timeout = this.resolveTimeout(options);
    const timeoutId = setTimeout(() => controller.abort(), timeout);
    try {
      const url = this.url;
      const headers: IHttpHeader = {...this.baseHeaders, ...options?.headers};
      delete headers['content-type']
      const response = await fetch(url, {
        method: 'POST',
        headers: headers,
        body: data,
        signal: controller.signal,
      });

      if (!response.ok) {
        const body: string = await response.json();
        throw new HttpStatusError(response.status, body);
      }

      const result = await response.json();

      if (result.errors) {
        const gqlErrors: Array<IGqlError> = result.errors
        if (result.errors.length === 1) {
          const gqlError = gqlErrors[0]
          if (gqlError) {
            throw new GqlError(gqlError)
          }
        } else if (result.errors.length > 1) {
          throw new GqlMultiError(gqlErrors.map(e => new GqlError(e)))
        }
      }
      return result.data
    } catch (error) {
      throw this.errorHandler(error as Error)
    } finally {
      clearTimeout(timeoutId);
    }
  }
}

export default HttpGqlClient
export {HttpGqlClient}
