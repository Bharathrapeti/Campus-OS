import { env } from '../config/env.js';
import { AppError } from '../errors/AppError.js';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Verify Origin header (when supplied by a browser) matches CLIENT_ORIGIN on state-changing routes.
 */
export function verifyOriginCsrf(req, _res, next) {
  if (!MUTATING_METHODS.has(req.method)) {
    return next();
  }

  const origin = req.get('origin');
  if (origin && origin !== env.CLIENT_ORIGIN) {
    return next(
      new AppError('Cross-origin request rejected', {
        statusCode: 403,
        code: 'CSRF_ORIGIN_MISMATCH',
      })
    );
  }

  return next();
}
