import { sendSuccess } from '../../shared/response.js';
import { clearAuthCookies, REFRESH_COOKIE_NAME, setAuthCookies } from '../../utils/authTokens.js';
import * as authService from './auth.service.js';

function getRequestMeta(req) {
  return {
    userAgent: req.get('user-agent') || null,
    ipAddress: req.ip || null,
  };
}

export async function register(req, res, next) {
  try {
    const { user, tokens } = await authService.registerWithPassword(req.body, getRequestMeta(req));
    setAuthCookies(res, tokens);
    sendSuccess(res, { user }, { statusCode: 201 });
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { user, tokens } = await authService.loginWithPassword(req.body, getRequestMeta(req));
    setAuthCookies(res, tokens);
    sendSuccess(res, { user });
  } catch (err) {
    next(err);
  }
}

export function createGoogleAuthHandler(verifyGoogleIdToken) {
  return async function googleAuth(req, res, next) {
    try {
      const { user, tokens } = await authService.authenticateWithGoogle(
        req.body,
        getRequestMeta(req),
        verifyGoogleIdToken
      );
      setAuthCookies(res, tokens);
      sendSuccess(res, { user });
    } catch (err) {
      next(err);
    }
  };
}

export async function refresh(req, res, next) {
  try {
    const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
    const { user, tokens } = await authService.refreshSession(rawRefreshToken, getRequestMeta(req));
    setAuthCookies(res, tokens);
    sendSuccess(res, { user });
  } catch (err) {
    next(err);
  }
}

export async function logout(req, res, next) {
  try {
    const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
    await authService.logoutSession(rawRefreshToken);
    clearAuthCookies(res);
    sendSuccess(res, { message: 'Signed out successfully' });
  } catch (err) {
    next(err);
  }
}

export async function me(req, res, next) {
  try {
    const user = await authService.getAuthenticatedProfile(req.auth.userId);
    sendSuccess(res, { user });
  } catch (err) {
    next(err);
  }
}

export async function forgotPassword(req, res, next) {
  try {
    const result = await authService.requestPasswordReset(req.body);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
}

export async function resetPassword(req, res, next) {
  try {
    const result = await authService.resetPassword(req.body, getRequestMeta(req));
    clearAuthCookies(res);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
}
