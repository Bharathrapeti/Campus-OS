import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';

export function createAuthRateLimiter({ max = 30, windowMs = 15 * 60 * 1000 } = {}) {
  return rateLimit({
    windowMs,
    max: env.NODE_ENV === 'test' ? 1000 : max,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many authentication attempts. Please try again later.',
      },
    },
  });
}
