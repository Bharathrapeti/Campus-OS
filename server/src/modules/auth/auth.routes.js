import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { createAuthRateLimiter } from '../../middleware/rateLimit.js';
import { validateRequest } from '../../middleware/validate.js';
import * as authController from './auth.controller.js';
import {
  forgotPasswordSchema,
  googleAuthSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from './auth.validation.js';

export function createAuthRouter({ verifyGoogleIdToken } = {}) {
  const router = Router();
  const authLimiter = createAuthRateLimiter();

  router.post(
    '/register',
    authLimiter,
    validateRequest({ body: registerSchema }),
    authController.register
  );
  router.post('/login', authLimiter, validateRequest({ body: loginSchema }), authController.login);
  router.post(
    '/google',
    authLimiter,
    validateRequest({ body: googleAuthSchema }),
    authController.createGoogleAuthHandler(verifyGoogleIdToken)
  );
  router.post('/refresh', authLimiter, authController.refresh);
  router.post('/logout', authController.logout);
  router.get('/me', authenticate, authController.me);
  router.post(
    '/forgot-password',
    authLimiter,
    validateRequest({ body: forgotPasswordSchema }),
    authController.forgotPassword
  );
  router.post(
    '/reset-password',
    authLimiter,
    validateRequest({ body: resetPasswordSchema }),
    authController.resetPassword
  );

  return router;
}
