import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export const ACCESS_COOKIE_NAME = 'campusos_access';
export const REFRESH_COOKIE_NAME = 'campusos_refresh';
export const CSRF_COOKIE_NAME = 'campusos_csrf';

const isProduction = env.NODE_ENV === 'production';
const cookieSameSite = env.COOKIE_SAME_SITE;
const cookieSecure = isProduction || cookieSameSite === 'none';

export function hashToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateOpaqueToken(bytes = 48) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function signAccessToken({ userId, email }) {
  return jwt.sign({ sub: userId, email, type: 'access' }, env.JWT_ACCESS_SECRET, {
    expiresIn: env.ACCESS_TOKEN_TTL,
  });
}

export function verifyAccessToken(token) {
  const payload = jwt.verify(token, env.JWT_ACCESS_SECRET);
  if (payload.type !== 'access' || !payload.sub) {
    throw new Error('Invalid access token payload');
  }
  return payload;
}

export function signPasswordResetToken(user) {
  const secretSuffix = user.passwordHash ? user.passwordHash.slice(0, 16) : 'no-password-set';
  return jwt.sign(
    { sub: user.id, type: 'password_reset' },
    `${env.JWT_ACCESS_SECRET}:${secretSuffix}`,
    {
      expiresIn: '30m',
    }
  );
}

export function verifyPasswordResetToken(token, user) {
  const secretSuffix = user.passwordHash ? user.passwordHash.slice(0, 16) : 'no-password-set';
  const payload = jwt.verify(token, `${env.JWT_ACCESS_SECRET}:${secretSuffix}`);
  if (payload.type !== 'password_reset' || payload.sub !== user.id) {
    throw new Error('Invalid password reset token');
  }
  return payload;
}

export function getRefreshExpiryDate() {
  return new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
}

export function setAuthCookies(res, { accessToken, refreshToken }) {
  const csrfToken = generateOpaqueToken(24);

  res.cookie(ACCESS_COOKIE_NAME, accessToken, {
    httpOnly: true,
    sameSite: cookieSameSite,
    secure: cookieSecure,
    path: '/api/v1',
    maxAge: 15 * 60 * 1000,
  });

  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    httpOnly: true,
    sameSite: cookieSameSite,
    secure: cookieSecure,
    path: '/api/v1/auth',
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  });

  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false,
    sameSite: cookieSameSite,
    secure: cookieSecure,
    path: '/',
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  });
}

export function clearAuthCookies(res) {
  const baseOptions = {
    sameSite: cookieSameSite,
    secure: cookieSecure,
  };

  res.clearCookie(ACCESS_COOKIE_NAME, { ...baseOptions, httpOnly: true, path: '/api/v1' });
  res.clearCookie(REFRESH_COOKIE_NAME, { ...baseOptions, httpOnly: true, path: '/api/v1/auth' });
  res.clearCookie(CSRF_COOKIE_NAME, { ...baseOptions, httpOnly: false, path: '/' });
}
