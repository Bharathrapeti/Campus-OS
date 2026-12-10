import bcrypt from 'bcryptjs';
import { OAuth2Client } from 'google-auth-library';
import { env } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../errors/AppError.js';
import { buildAuthContext } from '../../middleware/auth.js';
import { recordAuditLog } from '../../utils/audit.js';
import {
  generateOpaqueToken,
  getRefreshExpiryDate,
  hashToken,
  signAccessToken,
  signPasswordResetToken,
  verifyPasswordResetToken,
} from '../../utils/authTokens.js';

const BCRYPT_ROUNDS = 12;
const DUMMY_PASSWORD_HASH = '$2a$12$C6UzMDM.H6dfI/f/IKcEeO9Y7qW6x5tK2Y4lM5i3R6J6B8qH3wE7i';

const googleClient = new OAuth2Client(env.GOOGLE_CLIENT_ID || undefined);

const USER_WITH_ROLES_INCLUDE = {
  studentProfile: { select: { departmentId: true, studentIdentifier: true, academicYear: true } },
  facultyProfile: { select: { departmentId: true, employeeIdentifier: true, designation: true } },
  userRoles: {
    include: {
      role: {
        include: {
          permissions: {
            include: { permission: true },
          },
        },
      },
    },
  },
};

export async function defaultGoogleVerifier(idToken) {
  if (!env.GOOGLE_CLIENT_ID) {
    throw new AppError('Google OAuth is not configured on the server', {
      statusCode: 503,
      code: 'GOOGLE_OAUTH_UNCONFIGURED',
    });
  }

  const ticket = await googleClient.verifyIdToken({
    idToken,
    audience: env.GOOGLE_CLIENT_ID,
  });
  return ticket.getPayload();
}

function assertAccountCanSignIn(user) {
  if (user.accountStatus === 'DISABLED') {
    throw new AppError('Account is disabled', { statusCode: 403, code: 'ACCOUNT_DISABLED' });
  }
  if (user.accountStatus === 'REJECTED') {
    throw new AppError('Account verification was rejected', {
      statusCode: 403,
      code: 'ACCOUNT_REJECTED',
    });
  }
}

export function formatPublicUser(user) {
  const context = buildAuthContext(user);
  return {
    id: context.userId,
    name: context.name,
    email: context.email,
    avatarUrl: context.avatarUrl,
    accountStatus: context.accountStatus,
    emailVerified: context.emailVerified,
    departmentId: context.departmentId,
    roles: context.roles,
    roleAssignments: context.roleAssignments,
    permissions: context.permissions,
    hasCompletedOnboarding: Boolean(user.studentProfile || user.facultyProfile),
  };
}

async function issueSessionTokens(user, { userAgent = null, ipAddress = null } = {}, db = prisma) {
  const rawRefreshToken = generateOpaqueToken(48);
  const refreshHash = hashToken(rawRefreshToken);

  await db.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: refreshHash,
      expiresAt: getRefreshExpiryDate(),
      userAgent,
      ipAddress,
    },
  });

  const accessToken = signAccessToken({ userId: user.id, email: user.email });
  return { accessToken, refreshToken: rawRefreshToken };
}

export async function registerWithPassword({ name, email, password }, meta = {}) {
  const normalizedEmail = email.trim().toLowerCase();

  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) {
    throw new AppError('An account with this email already exists', {
      statusCode: 409,
      code: 'EMAIL_ALREADY_EXISTS',
    });
  }

  const studentRole = await prisma.role.findUnique({ where: { name: 'STUDENT' } });
  if (!studentRole) {
    throw new AppError('Base STUDENT role is missing; run database seed', {
      statusCode: 500,
      code: 'ROLE_CONFIGURATION_ERROR',
    });
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  const createdUser = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: name.trim(),
        email: normalizedEmail,
        passwordHash,
        accountStatus: 'PENDING_VERIFICATION',
        emailVerified: false,
        userRoles: {
          create: {
            roleId: studentRole.id,
          },
        },
      },
      include: USER_WITH_ROLES_INCLUDE,
    });

    await recordAuditLog(
      {
        actorId: user.id,
        action: 'USER_REGISTERED',
        targetType: 'User',
        targetId: user.id,
        metadata: { method: 'password' },
        ipAddress: meta.ipAddress || null,
      },
      tx
    );

    return user;
  });

  const tokens = await issueSessionTokens(createdUser, meta);
  return { user: formatPublicUser(createdUser), tokens };
}

export async function loginWithPassword({ email, password }, meta = {}) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    include: USER_WITH_ROLES_INCLUDE,
  });

  if (!user || !user.passwordHash) {
    await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
    throw new AppError('Invalid email or password', {
      statusCode: 401,
      code: 'INVALID_CREDENTIALS',
    });
  }

  const matches = await bcrypt.compare(password, user.passwordHash);
  if (!matches) {
    throw new AppError('Invalid email or password', {
      statusCode: 401,
      code: 'INVALID_CREDENTIALS',
    });
  }

  assertAccountCanSignIn(user);

  const updatedUser = await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
    include: USER_WITH_ROLES_INCLUDE,
  });

  const tokens = await issueSessionTokens(updatedUser, meta);
  return { user: formatPublicUser(updatedUser), tokens };
}

export async function authenticateWithGoogle(
  { idToken },
  meta = {},
  verifyGoogleIdToken = defaultGoogleVerifier
) {
  let payload;
  try {
    payload = await verifyGoogleIdToken(idToken);
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError('Invalid Google identity token', {
      statusCode: 401,
      code: 'INVALID_GOOGLE_TOKEN',
    });
  }

  if (!payload || !payload.sub || !payload.email || payload.email_verified !== true) {
    throw new AppError('Google account email is not verified', {
      statusCode: 401,
      code: 'UNVERIFIED_GOOGLE_EMAIL',
    });
  }

  const normalizedEmail = payload.email.trim().toLowerCase();
  let user = await prisma.user.findFirst({
    where: {
      OR: [{ googleId: payload.sub }, { email: normalizedEmail }],
    },
    include: USER_WITH_ROLES_INCLUDE,
  });

  if (!user) {
    const studentRole = await prisma.role.findUnique({ where: { name: 'STUDENT' } });
    if (!studentRole) {
      throw new AppError('Base STUDENT role is missing; run database seed', {
        statusCode: 500,
        code: 'ROLE_CONFIGURATION_ERROR',
      });
    }

    user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          name: payload.name || normalizedEmail.split('@')[0],
          email: normalizedEmail,
          googleId: payload.sub,
          avatarUrl: payload.picture || null,
          accountStatus: 'PENDING_VERIFICATION',
          emailVerified: true,
          emailVerifiedAt: new Date(),
          lastLoginAt: new Date(),
          userRoles: {
            create: { roleId: studentRole.id },
          },
        },
        include: USER_WITH_ROLES_INCLUDE,
      });

      await recordAuditLog(
        {
          actorId: created.id,
          action: 'USER_REGISTERED',
          targetType: 'User',
          targetId: created.id,
          metadata: { method: 'google_oauth' },
          ipAddress: meta.ipAddress || null,
        },
        tx
      );

      return created;
    });
  } else {
    assertAccountCanSignIn(user);
    user = await prisma.user.update({
      where: { id: user.id },
      data: {
        googleId: user.googleId || payload.sub,
        avatarUrl: user.avatarUrl || payload.picture || null,
        emailVerified: true,
        emailVerifiedAt: user.emailVerifiedAt || new Date(),
        lastLoginAt: new Date(),
      },
      include: USER_WITH_ROLES_INCLUDE,
    });
  }

  const tokens = await issueSessionTokens(user, meta);
  return { user: formatPublicUser(user), tokens };
}

export async function refreshSession(rawRefreshToken, meta = {}) {
  if (!rawRefreshToken) {
    throw new AppError('Refresh token is required', {
      statusCode: 401,
      code: 'UNAUTHORIZED',
    });
  }

  const tokenHash = hashToken(rawRefreshToken);
  const stored = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: USER_WITH_ROLES_INCLUDE,
      },
    },
  });

  if (!stored) {
    throw new AppError('Invalid refresh session', {
      statusCode: 401,
      code: 'INVALID_REFRESH_TOKEN',
    });
  }

  if (stored.revokedAt !== null) {
    await prisma.$transaction(async (tx) => {
      await tx.refreshToken.updateMany({
        where: { userId: stored.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await recordAuditLog(
        {
          actorId: stored.userId,
          action: 'REFRESH_TOKEN_REUSE_DETECTED',
          targetType: 'User',
          targetId: stored.userId,
          ipAddress: meta.ipAddress || null,
        },
        tx
      );
    });

    throw new AppError('Session invalidated due to token reuse', {
      statusCode: 401,
      code: 'TOKEN_REUSE_DETECTED',
    });
  }

  if (stored.expiresAt <= new Date()) {
    throw new AppError('Refresh session expired', {
      statusCode: 401,
      code: 'REFRESH_TOKEN_EXPIRED',
    });
  }

  assertAccountCanSignIn(stored.user);

  const tokens = await prisma.$transaction(async (tx) => {
    await tx.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    return issueSessionTokens(stored.user, meta, tx);
  });

  return { user: formatPublicUser(stored.user), tokens };
}

export async function logoutSession(rawRefreshToken) {
  if (!rawRefreshToken) return;
  const tokenHash = hashToken(rawRefreshToken);
  await prisma.refreshToken.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function getAuthenticatedProfile(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: USER_WITH_ROLES_INCLUDE,
  });

  if (!user) {
    throw new AppError('User not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  return formatPublicUser(user);
}

export async function requestPasswordReset({ email }, onTokenGenerated = null) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });

  if (user && user.passwordHash && user.accountStatus !== 'DISABLED') {
    const resetToken = signPasswordResetToken(user);
    if (typeof onTokenGenerated === 'function') {
      await onTokenGenerated({ userId: user.id, email: user.email, resetToken });
    }
  }

  return {
    message: 'If an account matches that email, password reset instructions have been issued.',
  };
}

export async function resetPassword({ email, token, newPassword }, meta = {}) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });

  if (!user || user.accountStatus === 'DISABLED') {
    throw new AppError('Invalid or expired password reset token', {
      statusCode: 400,
      code: 'INVALID_RESET_TOKEN',
    });
  }

  try {
    verifyPasswordResetToken(token, user);
  } catch {
    throw new AppError('Invalid or expired password reset token', {
      statusCode: 400,
      code: 'INVALID_RESET_TOKEN',
    });
  }

  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    await tx.refreshToken.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await recordAuditLog(
      {
        actorId: user.id,
        action: 'PASSWORD_RESET_COMPLETED',
        targetType: 'User',
        targetId: user.id,
        ipAddress: meta.ipAddress || null,
      },
      tx
    );
  });

  return { message: 'Password has been reset successfully. Please sign in again.' };
}
