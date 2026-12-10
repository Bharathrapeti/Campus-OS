import { prisma } from '../../config/prisma.js';
import { AppError } from '../../errors/AppError.js';
import { recordAuditLog } from '../../utils/audit.js';
import { saveUploadedImage } from '../../utils/storage.js';
import { formatPublicUser } from '../auth/auth.service.js';

const USER_DETAIL_INCLUDE = {
  studentProfile: {
    include: {
      department: { select: { id: true, name: true, code: true } },
    },
  },
  facultyProfile: {
    include: {
      department: { select: { id: true, name: true, code: true } },
    },
  },
  userRoles: {
    include: {
      role: {
        include: {
          permissions: { include: { permission: true } },
        },
      },
    },
  },
};

function sanitizeUserRecord(user) {
  return {
    ...formatPublicUser(user),
    studentProfile: user.studentProfile,
    facultyProfile: user.facultyProfile,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
  };
}

function getScopedDepartmentIds(authContext, requiredRoleName = 'DEPARTMENT_ADMIN') {
  return authContext.roleAssignments
    .filter((ra) => ra.roleName === requiredRoleName && ra.departmentId)
    .map((ra) => ra.departmentId);
}

export async function getOwnUserProfile(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: USER_DETAIL_INCLUDE,
  });

  if (!user) {
    throw new AppError('User not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  return sanitizeUserRecord(user);
}

export async function submitOnboarding(userId, input) {
  const department = await prisma.department.findUnique({
    where: { id: input.departmentId },
  });
  if (!department || !department.isActive) {
    throw new AppError('Selected department was not found or is inactive', {
      statusCode: 400,
      code: 'INVALID_DEPARTMENT',
    });
  }

  const updated = await prisma.$transaction(async (tx) => {
    const existingUser = await tx.user.findUnique({
      where: { id: userId },
      include: { studentProfile: true, facultyProfile: true },
    });

    if (!existingUser) {
      throw new AppError('User not found', { statusCode: 404, code: 'NOT_FOUND' });
    }

    if (input.profileType === 'STUDENT') {
      if (existingUser.facultyProfile) {
        throw new AppError('Faculty profile already exists for this account', {
          statusCode: 409,
          code: 'PROFILE_TYPE_CONFLICT',
        });
      }

      await tx.studentProfile.upsert({
        where: { userId },
        update: {
          studentIdentifier: input.studentIdentifier,
          departmentId: input.departmentId,
          academicYear: input.academicYear,
          programme: input.programme,
          bio: input.bio || null,
          interests: input.interests,
          skills: input.skills,
        },
        create: {
          userId,
          studentIdentifier: input.studentIdentifier,
          departmentId: input.departmentId,
          academicYear: input.academicYear,
          programme: input.programme,
          bio: input.bio || null,
          interests: input.interests,
          skills: input.skills,
        },
      });
    } else {
      if (existingUser.studentProfile) {
        throw new AppError('Student profile already exists for this account', {
          statusCode: 409,
          code: 'PROFILE_TYPE_CONFLICT',
        });
      }

      await tx.facultyProfile.upsert({
        where: { userId },
        update: {
          employeeIdentifier: input.employeeIdentifier,
          departmentId: input.departmentId,
          designation: input.designation,
          officeLocation: input.officeLocation || null,
          bio: input.bio || null,
        },
        create: {
          userId,
          employeeIdentifier: input.employeeIdentifier,
          departmentId: input.departmentId,
          designation: input.designation,
          officeLocation: input.officeLocation || null,
          bio: input.bio || null,
        },
      });
    }

    return tx.user.findUnique({
      where: { id: userId },
      include: USER_DETAIL_INCLUDE,
    });
  });

  return sanitizeUserRecord(updated);
}

export async function updateOwnProfile(userId, input) {
  const existingUser = await prisma.user.findUnique({
    where: { id: userId },
    include: { studentProfile: true, facultyProfile: true },
  });

  if (!existingUser) {
    throw new AppError('User not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  if (
    (input.interests !== undefined || input.skills !== undefined) &&
    !existingUser.studentProfile
  ) {
    throw new AppError('Interests and skills can only be edited on a student profile', {
      statusCode: 400,
      code: 'PROFILE_FIELD_NOT_APPLICABLE',
    });
  }

  if (input.officeLocation !== undefined && !existingUser.facultyProfile) {
    throw new AppError('Office location can only be edited on a faculty profile', {
      statusCode: 400,
      code: 'PROFILE_FIELD_NOT_APPLICABLE',
    });
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (input.name !== undefined) {
      await tx.user.update({
        where: { id: userId },
        data: { name: input.name },
      });
    }

    if (
      existingUser.studentProfile &&
      (input.bio !== undefined || input.interests !== undefined || input.skills !== undefined)
    ) {
      await tx.studentProfile.update({
        where: { userId },
        data: {
          ...(input.bio !== undefined ? { bio: input.bio } : {}),
          ...(input.interests !== undefined ? { interests: input.interests } : {}),
          ...(input.skills !== undefined ? { skills: input.skills } : {}),
        },
      });
    }

    if (
      existingUser.facultyProfile &&
      (input.bio !== undefined || input.officeLocation !== undefined)
    ) {
      await tx.facultyProfile.update({
        where: { userId },
        data: {
          ...(input.bio !== undefined ? { bio: input.bio } : {}),
          ...(input.officeLocation !== undefined ? { officeLocation: input.officeLocation } : {}),
        },
      });
    }

    return tx.user.findUnique({
      where: { id: userId },
      include: USER_DETAIL_INCLUDE,
    });
  });

  return sanitizeUserRecord(updated);
}

export async function updateOwnAvatar(userId, file, meta = {}) {
  const updated = await prisma.$transaction(async (tx) => {
    const fileRecord = await saveUploadedImage(
      {
        buffer: file.buffer,
        originalName: file.originalname,
        declaredMime: file.mimetype,
        uploaderId: userId,
        folder: 'avatars',
      },
      tx
    );

    const user = await tx.user.update({
      where: { id: userId },
      data: { avatarUrl: fileRecord.url },
      include: USER_DETAIL_INCLUDE,
    });

    await recordAuditLog(
      {
        actorId: userId,
        action: 'USER_AVATAR_UPDATED',
        targetType: 'User',
        targetId: userId,
        metadata: { fileId: fileRecord.id },
        ipAddress: meta.ipAddress || null,
      },
      tx
    );

    return user;
  });

  return sanitizeUserRecord(updated);
}

export async function listUsers(authContext, { departmentId, status, search, page, limit }) {
  const isSuperAdmin = authContext.isSuperAdmin;
  const adminDeptIds = getScopedDepartmentIds(authContext, 'DEPARTMENT_ADMIN');

  if (!isSuperAdmin && adminDeptIds.length === 0) {
    throw new AppError('Forbidden', { statusCode: 403, code: 'FORBIDDEN' });
  }

  let effectiveDepartmentIds = null;
  if (isSuperAdmin) {
    effectiveDepartmentIds = departmentId ? [departmentId] : null;
  } else {
    if (departmentId && !adminDeptIds.includes(departmentId)) {
      throw new AppError('You cannot access users outside your assigned department', {
        statusCode: 403,
        code: 'FORBIDDEN',
      });
    }
    effectiveDepartmentIds = departmentId ? [departmentId] : adminDeptIds;
  }

  const andClauses = [];
  if (status) {
    andClauses.push({ accountStatus: status });
  }
  if (effectiveDepartmentIds) {
    andClauses.push({
      OR: [
        { studentProfile: { departmentId: { in: effectiveDepartmentIds } } },
        { facultyProfile: { departmentId: { in: effectiveDepartmentIds } } },
      ],
    });
  }
  if (search) {
    andClauses.push({
      OR: [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ],
    });
  }

  const where = andClauses.length ? { AND: andClauses } : {};
  const skip = (page - 1) * limit;
  const [total, users] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      include: USER_DETAIL_INCLUDE,
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
  ]);

  return {
    items: users.map(sanitizeUserRecord),
    meta: { page, limit, total },
  };
}

export async function listAuthorizedStudents(
  authContext,
  { departmentId, academicYear, search, page, limit }
) {
  const isSuperAdmin = authContext.isSuperAdmin;
  const adminDeptIds = getScopedDepartmentIds(authContext, 'DEPARTMENT_ADMIN');
  const isFaculty = authContext.roles.includes('FACULTY');

  const authorizedDeptIds = new Set(adminDeptIds);
  if (isFaculty && authContext.departmentId) {
    authorizedDeptIds.add(authContext.departmentId);
  }

  if (!isSuperAdmin && authorizedDeptIds.size === 0) {
    throw new AppError('You do not have permission to view the student directory', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }

  let effectiveDeptIds = null;
  if (isSuperAdmin) {
    effectiveDeptIds = departmentId ? [departmentId] : null;
  } else {
    if (departmentId && !authorizedDeptIds.has(departmentId)) {
      throw new AppError('You cannot view students outside your authorized department scope', {
        statusCode: 403,
        code: 'FORBIDDEN',
      });
    }
    effectiveDeptIds = departmentId ? [departmentId] : [...authorizedDeptIds];
  }

  const where = {
    user: { accountStatus: 'ACTIVE' },
    ...(effectiveDeptIds ? { departmentId: { in: effectiveDeptIds } } : {}),
    ...(academicYear ? { academicYear } : {}),
    ...(search
      ? {
          OR: [
            { studentIdentifier: { contains: search, mode: 'insensitive' } },
            { programme: { contains: search, mode: 'insensitive' } },
            { user: { name: { contains: search, mode: 'insensitive' } } },
            { user: { email: { contains: search, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };

  const skip = (page - 1) * limit;
  const [total, profiles] = await Promise.all([
    prisma.studentProfile.count({ where }),
    prisma.studentProfile.findMany({
      where,
      include: {
        department: { select: { id: true, name: true, code: true } },
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            avatarUrl: true,
            accountStatus: true,
          },
        },
      },
      orderBy: [{ academicYear: 'asc' }, { user: { name: 'asc' } }],
      skip,
      take: limit,
    }),
  ]);

  return {
    items: profiles.map((p) => ({
      id: p.id,
      userId: p.userId,
      name: p.user.name,
      email: p.user.email,
      avatarUrl: p.user.avatarUrl,
      studentIdentifier: p.studentIdentifier,
      department: p.department,
      academicYear: p.academicYear,
      programme: p.programme,
      interests: p.interests,
      skills: p.skills,
    })),
    meta: { page, limit, total },
  };
}

export async function updateUserStatus(
  authContext,
  targetUserId,
  { accountStatus, reason = null },
  meta = {}
) {
  if (targetUserId === authContext.userId && accountStatus !== 'ACTIVE') {
    throw new AppError('Administrators cannot deactivate or reject their own active account', {
      statusCode: 400,
      code: 'SELF_STATUS_LOCKOUT',
    });
  }

  const targetUser = await prisma.user.findUnique({
    where: { id: targetUserId },
    include: USER_DETAIL_INCLUDE,
  });

  if (!targetUser) {
    throw new AppError('User not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  if (!authContext.isSuperAdmin) {
    const adminDeptIds = getScopedDepartmentIds(authContext, 'DEPARTMENT_ADMIN');
    const targetDeptId =
      targetUser.studentProfile?.departmentId || targetUser.facultyProfile?.departmentId || null;

    if (!targetDeptId || !adminDeptIds.includes(targetDeptId)) {
      throw new AppError('You cannot update users outside your assigned department', {
        statusCode: 403,
        code: 'FORBIDDEN',
      });
    }

    const targetIsAdmin = targetUser.userRoles.some(
      (ur) => ur.role.name === 'SUPER_ADMIN' || ur.role.name === 'DEPARTMENT_ADMIN'
    );
    if (targetIsAdmin) {
      throw new AppError('Department administrators cannot alter administrator account statuses', {
        statusCode: 403,
        code: 'FORBIDDEN',
      });
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id: targetUserId },
      data: { accountStatus },
      include: USER_DETAIL_INCLUDE,
    });

    if (accountStatus === 'DISABLED' || accountStatus === 'REJECTED') {
      await tx.refreshToken.updateMany({
        where: { userId: targetUserId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    await recordAuditLog(
      {
        actorId: authContext.userId,
        action: 'USER_STATUS_UPDATED',
        targetType: 'User',
        targetId: targetUserId,
        metadata: {
          previousStatus: targetUser.accountStatus,
          newStatus: accountStatus,
          reason,
        },
        ipAddress: meta.ipAddress || null,
      },
      tx
    );

    return user;
  });

  return sanitizeUserRecord(updated);
}

export async function updateUserRoles(authContext, targetUserId, { roles }, meta = {}) {
  if (!authContext.hasPermission('USER_ADMIN')) {
    throw new AppError('Only authorized administrators can assign roles', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }

  const targetUser = await prisma.user.findUnique({ where: { id: targetUserId } });
  if (!targetUser) {
    throw new AppError('User not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  const roleRecords = await prisma.role.findMany({
    where: { name: { in: roles.map((r) => r.roleName) } },
  });
  const roleByName = Object.fromEntries(roleRecords.map((r) => [r.name, r]));

  for (const assignment of roles) {
    if (!roleByName[assignment.roleName]) {
      throw new AppError(`Role not configured: ${assignment.roleName}`, {
        statusCode: 400,
        code: 'INVALID_ROLE',
      });
    }
    if (assignment.roleName === 'DEPARTMENT_ADMIN' && !assignment.departmentId) {
      throw new AppError('DEPARTMENT_ADMIN role requires a departmentId scope', {
        statusCode: 400,
        code: 'DEPARTMENT_SCOPE_REQUIRED',
      });
    }
    if (assignment.roleName === 'CLUB_COORDINATOR' && !assignment.clubId) {
      throw new AppError('CLUB_COORDINATOR role requires a clubId scope', {
        statusCode: 400,
        code: 'CLUB_SCOPE_REQUIRED',
      });
    }
    if (assignment.departmentId) {
      const dept = await prisma.department.findUnique({ where: { id: assignment.departmentId } });
      if (!dept) {
        throw new AppError(`Department not found: ${assignment.departmentId}`, {
          statusCode: 400,
          code: 'INVALID_DEPARTMENT',
        });
      }
    }
    if (assignment.clubId) {
      const club = await prisma.club.findUnique({ where: { id: assignment.clubId } });
      if (!club) {
        throw new AppError(`Club not found: ${assignment.clubId}`, {
          statusCode: 400,
          code: 'INVALID_CLUB',
        });
      }
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.userRole.deleteMany({ where: { userId: targetUserId } });

    for (const assignment of roles) {
      await tx.userRole.create({
        data: {
          userId: targetUserId,
          roleId: roleByName[assignment.roleName].id,
          departmentId: assignment.departmentId || null,
          clubId: assignment.clubId || null,
          assignedById: authContext.userId,
        },
      });
    }

    await recordAuditLog(
      {
        actorId: authContext.userId,
        action: 'USER_ROLES_UPDATED',
        targetType: 'User',
        targetId: targetUserId,
        metadata: { roles },
        ipAddress: meta.ipAddress || null,
      },
      tx
    );

    return tx.user.findUnique({
      where: { id: targetUserId },
      include: USER_DETAIL_INCLUDE,
    });
  });

  return sanitizeUserRecord(updated);
}
