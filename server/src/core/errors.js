export class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (code = 'BAD_REQUEST', message = 'Bad request', details) => new AppError(400, code, message, details);
export const unauthorized = (message = 'Sign in required') => new AppError(401, 'UNAUTHORIZED', message);
export const forbidden = (message = 'Not allowed') => new AppError(403, 'FORBIDDEN', message);
// Use notFound for other tenants' data too — never reveal that it exists.
export const notFound = (what = 'Resource') => new AppError(404, 'NOT_FOUND', `${what} not found`);
export const conflict = (code = 'CONFLICT', message = 'Conflict', details) => new AppError(409, code, message, details);
