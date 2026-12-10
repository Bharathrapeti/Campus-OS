import { ZodError } from 'zod';
import { AppError } from '../errors/AppError.js';
import { sendError } from '../shared/response.js';

export function errorHandler(err, _req, res, _next) {
  if (err instanceof ZodError) {
    return sendError(res, {
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Request validation failed',
      fieldErrors: err.flatten().fieldErrors,
    });
  }

  if (err instanceof AppError) {
    return sendError(res, {
      statusCode: err.statusCode,
      code: err.code,
      message: err.message,
      fieldErrors: err.fieldErrors,
    });
  }

  console.error('Unhandled server error:', err);
  return sendError(res, {
    statusCode: 500,
    code: 'INTERNAL_ERROR',
    message: 'An unexpected error occurred',
  });
}
