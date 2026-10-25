import { ZodError } from 'zod';
import { AppError } from '../errors.js';
import { logger } from '../logger.js';

export function notFoundHandler(req, res) {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: `No route ${req.method} ${req.originalUrl}` } });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  if (err instanceof ZodError) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid input', details: err.issues } });
  }
  if (err instanceof AppError) {
    return res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
  }
  logger.error('unhandled error', { error: err.message, stack: err.stack, path: req.originalUrl });
  res.status(500).json({ error: { code: 'INTERNAL', message: 'Something went wrong' } });
}
