import { prisma } from '../config/prisma.js';
import { AppError } from '../errors/AppError.js';
import { ACCESS_COOKIE_NAME, verifyAccessToken } from '../utils/authTokens.js';

export function buildAuthContext(user) {
  const roleAssignments = user.userRoles.map((ur) => ({
    roleName: ur.role.name,
    departmentId: ur.departmentId,
    clubId: ur.clubId,
    permissionCodes: new Set(ur.role.permissions.map((rp) => rp.permission.code)),
  }));

  const isSuperAdmin = roleAssignments.some((ra) => ra.roleName === 'SUPER_ADMIN');
  const allPermissions = new Set();
  for (const ra of roleAssignments) {
    for (const code of ra.permissionCodes) {
      allPermissions.add(code);
    }
  }

  function hasPermission(permissionCode, scope = null) {
    if (!allPermissions.has(permissionCode)) {
      return false;
    }
    if (!scope || (!scope.departmentId && !scope.clubId)) {
      return true;
    }
    if (isSuperAdmin) {
      return true;
    }

    return roleAssignments.some((ra) => {
      if (!ra.permissionCodes.has(permissionCode)) {
        return false;
      }
      if (scope.departmentId && ra.departmentId !== scope.departmentId) {
        return false;
      }
      if (scope.clubId && ra.clubId !== scope.clubId) {
        return false;
      }
      return true;
    });
  }

  return {
    userId: user.id,
    name: user.name,
    email: user.email,
    avatarUrl: user.avatarUrl,
    accountStatus: user.accountStatus,
    emailVerified: user.emailVerified,
    departmentId: user.studentProfile?.departmentId || user.facultyProfile?.departmentId || null,
    roleAssignments: roleAssignments.map((ra) => ({
      roleName: ra.roleName,
      departmentId: ra.departmentId,
      clubId: ra.clubId,
    })),
    roles: [...new Set(roleAssignments.map((ra) => ra.roleName))],
    permissions: [...allPermissions],
    isSuperAdmin,
    hasPermission,
  };
}

export async function authenticate(req, _res, next) {
  try {
    const token = req.cookies?.[ACCESS_COOKIE_NAME];
    if (!token) {
      throw new AppError('Authentication required', {
        statusCode: 401,
        code: 'UNAUTHORIZED',
      });
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      throw new AppError('Invalid or expired session', {
        statusCode: 401,
        code: 'UNAUTHORIZED',
      });
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      include: {
        studentProfile: { select: { departmentId: true } },
        facultyProfile: { select: { departmentId: true } },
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
      },
    });

    if (!user) {
      throw new AppError('Invalid or expired session', {
        statusCode: 401,
        code: 'UNAUTHORIZED',
      });
    }

    if (user.accountStatus === 'DISABLED') {
      throw new AppError('Account is disabled', {
        statusCode: 403,
        code: 'ACCOUNT_DISABLED',
      });
    }

    if (user.accountStatus === 'REJECTED') {
      throw new AppError('Account verification was rejected', {
        statusCode: 403,
        code: 'ACCOUNT_REJECTED',
      });
    }

    req.auth = buildAuthContext(user);
    next();
  } catch (err) {
    next(err);
  }
}

export function requireActiveAccount(req, _res, next) {
  if (!req.auth) {
    return next(new AppError('Authentication required', { statusCode: 401, code: 'UNAUTHORIZED' }));
  }

  if (req.auth.accountStatus !== 'ACTIVE') {
    return next(
      new AppError('Account verification is pending administrator approval', {
        statusCode: 403,
        code: 'ACCOUNT_PENDING_VERIFICATION',
      })
    );
  }

  return next();
}

export function requirePermission(permissionCode, resolveScope = null) {
  return async (req, _res, next) => {
    try {
      if (!req.auth) {
        throw new AppError('Authentication required', { statusCode: 401, code: 'UNAUTHORIZED' });
      }

      const scope = resolveScope ? await resolveScope(req) : null;
      if (!req.auth.hasPermission(permissionCode, scope)) {
        throw new AppError('You do not have permission to perform this action', {
          statusCode: 403,
          code: 'FORBIDDEN',
        });
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}
