/**
 * Errors that cross the HTTP boundary carry a status and a stable code.
 */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = new.target.name
  }
}

export const notFound = (message = 'Not found.') => new AppError(404, 'not_found', message)
export const badRequest = (message: string, code = 'bad_request') => new AppError(400, code, message)
export const notImplemented = (message = 'Not available yet.') => new AppError(501, 'not_implemented', message)
export const tooMany = () => new AppError(429, 'rate_limited', 'Too many requests. Try again in a minute.')
