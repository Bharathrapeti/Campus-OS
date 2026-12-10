import { prisma } from '../../config/prisma.js';
import { AppError } from '../../errors/AppError.js';
import { recordAuditLog } from '../../utils/audit.js';
import { saveUploadedAttachment } from '../../utils/storage.js';

const ANNOUNCEMENT_INCLUDE = {
  author: {
    select: { id: true, name: true, email: true },
  },
  approver: {
    select: { id: true, name: true, email: true },
  },
  audiences: {
    include: {
      department: { select: { id: true, name: true, code: true } },
      club: { select: { id: true, name: true, slug: true } },
    },
  },
  attachments: {
    include: {
      fileMetadata: {
        select: {
          id: true,
          url: true,
          originalName: true,
          mimeType: true,
          sizeBytes: true,
          createdAt: true,
        },
      },
    },
  },
};

function getRoleScopedIds(authContext, roleName, field) {
  return authContext.roleAssignments
    .filter((ra) => ra.roleName === roleName && ra[field])
    .map((ra) => ra[field]);
}

async function validateAudienceReferences(audiences) {
  const deptIds = [...new Set(audiences.map((a) => a.departmentId).filter(Boolean))];
  const clubIds = [...new Set(audiences.map((a) => a.clubId).filter(Boolean))];

  if (deptIds.length > 0) {
    const count = await prisma.department.count({ where: { id: { in: deptIds } } });
    if (count !== deptIds.length) {
      throw new AppError('One or more targeted departments do not exist', {
        statusCode: 400,
        code: 'INVALID_DEPARTMENT',
      });
    }
  }

  if (clubIds.length > 0) {
    const count = await prisma.club.count({ where: { id: { in: clubIds } } });
    if (count !== clubIds.length) {
      throw new AppError('One or more targeted clubs do not exist', {
        statusCode: 400,
        code: 'INVALID_CLUB',
      });
    }
  }
}

function assertAuthorCanTargetAudiences(authContext, audiences) {
  if (authContext.isSuperAdmin) return;

  const isDeptAdmin = authContext.roles.includes('DEPARTMENT_ADMIN');
  const isFaculty = authContext.roles.includes('FACULTY');
  const isCoordinator = authContext.roles.includes('CLUB_COORDINATOR');

  const adminDeptIds = new Set(getRoleScopedIds(authContext, 'DEPARTMENT_ADMIN', 'departmentId'));
  const coordClubIds = new Set(getRoleScopedIds(authContext, 'CLUB_COORDINATOR', 'clubId'));

  for (const aud of audiences) {
    if (aud.audienceType === 'CLUB') {
      if (isCoordinator && coordClubIds.has(aud.clubId)) continue;
      if (isDeptAdmin) continue;
      throw new AppError('You can only target announcements to clubs you coordinate', {
        statusCode: 403,
        code: 'FORBIDDEN',
      });
    }

    if (!isFaculty && !isDeptAdmin) {
      throw new AppError('You can only target your assigned club audience', {
        statusCode: 403,
        code: 'FORBIDDEN',
      });
    }

    if (aud.audienceType === 'DEPARTMENT') {
      const allowed =
        (isDeptAdmin && adminDeptIds.has(aud.departmentId)) ||
        (isFaculty && authContext.departmentId === aud.departmentId);
      if (!allowed) {
        throw new AppError('You cannot target a department outside your scope', {
          statusCode: 403,
          code: 'FORBIDDEN',
        });
      }
    }
  }
}

function canAdminApproveOrPublishScope(authContext, audiences) {
  if (authContext.isSuperAdmin) return true;
  if (!authContext.roles.includes('DEPARTMENT_ADMIN')) return false;

  const adminDeptIds = new Set(getRoleScopedIds(authContext, 'DEPARTMENT_ADMIN', 'departmentId'));
  if (adminDeptIds.size === 0) return false;

  // Department Admin can approve/publish ONLY announcements strictly scoped to their department(s)
  return audiences.every(
    (aud) =>
      (aud.audienceType === 'DEPARTMENT' || aud.audienceType === 'ACADEMIC_YEAR') &&
      aud.departmentId &&
      adminDeptIds.has(aud.departmentId)
  );
}

async function getUserAudienceProfile(userId) {
  const [studentProfile, activeMemberships] = await Promise.all([
    prisma.studentProfile.findUnique({
      where: { userId },
      select: { departmentId: true, academicYear: true },
    }),
    prisma.clubMembership.findMany({
      where: { userId, status: 'ACTIVE' },
      select: { clubId: true },
    }),
  ]);

  return {
    studentProfile,
    activeClubIds: new Set(activeMemberships.map((m) => m.clubId)),
  };
}

export function doesUserMatchAudiences(authContext, userAudienceProfile, audiences) {
  const coordClubIds = new Set(getRoleScopedIds(authContext, 'CLUB_COORDINATOR', 'clubId'));
  const adminDeptIds = new Set(getRoleScopedIds(authContext, 'DEPARTMENT_ADMIN', 'departmentId'));

  return audiences.some((aud) => {
    switch (aud.audienceType) {
      case 'ALL':
        return true;
      case 'STUDENTS':
        return authContext.roles.includes('STUDENT') || Boolean(userAudienceProfile.studentProfile);
      case 'FACULTY':
        return authContext.roles.includes('FACULTY');
      case 'DEPARTMENT':
        return authContext.departmentId === aud.departmentId || adminDeptIds.has(aud.departmentId);
      case 'ACADEMIC_YEAR': {
        if (!userAudienceProfile.studentProfile) return false;
        if (userAudienceProfile.studentProfile.academicYear !== aud.academicYear) return false;
        if (
          aud.departmentId &&
          userAudienceProfile.studentProfile.departmentId !== aud.departmentId
        ) {
          return false;
        }
        return true;
      }
      case 'CLUB':
        return userAudienceProfile.activeClubIds.has(aud.clubId) || coordClubIds.has(aud.clubId);
      default:
        return false;
    }
  });
}

function isAnnouncementCurrentlyActive(announcement, now = new Date()) {
  if (announcement.status !== 'PUBLISHED') return false;
  if (announcement.publishAt && announcement.publishAt > now) return false;
  if (announcement.expiresAt && announcement.expiresAt <= now) return false;
  return true;
}

async function dispatchAnnouncementNotifications(tx, announcement) {
  const now = new Date();
  if (announcement.publishAt && announcement.publishAt > now) {
    return;
  }
  if (announcement.expiresAt && announcement.expiresAt <= now) {
    return;
  }

  const audienceConditions = [];
  let targetAll = false;

  for (const aud of announcement.audiences) {
    if (aud.audienceType === 'ALL') {
      targetAll = true;
      break;
    }
    if (aud.audienceType === 'STUDENTS') {
      audienceConditions.push({
        userRoles: { some: { role: { name: 'STUDENT' } } },
      });
    } else if (aud.audienceType === 'FACULTY') {
      audienceConditions.push({
        userRoles: { some: { role: { name: 'FACULTY' } } },
      });
    } else if (aud.audienceType === 'DEPARTMENT' && aud.departmentId) {
      audienceConditions.push({ studentProfile: { departmentId: aud.departmentId } });
      audienceConditions.push({ facultyProfile: { departmentId: aud.departmentId } });
    } else if (aud.audienceType === 'ACADEMIC_YEAR' && aud.academicYear) {
      audienceConditions.push({
        studentProfile: {
          academicYear: aud.academicYear,
          ...(aud.departmentId ? { departmentId: aud.departmentId } : {}),
        },
      });
    } else if (aud.audienceType === 'CLUB' && aud.clubId) {
      audienceConditions.push({
        clubMemberships: { some: { clubId: aud.clubId, status: 'ACTIVE' } },
      });
      audienceConditions.push({
        userRoles: { some: { clubId: aud.clubId } },
      });
    }
  }

  const where = {
    accountStatus: 'ACTIVE',
    id: { not: announcement.authorId },
    ...(targetAll
      ? {}
      : audienceConditions.length > 0
        ? { OR: audienceConditions }
        : { id: '__none__' }),
  };

  const candidates = await tx.user.findMany({
    where,
    select: {
      id: true,
      notificationPreference: {
        select: { inAppEnabled: true, announcementAlerts: true },
      },
    },
  });

  const recipients = candidates.filter(
    (u) =>
      u.notificationPreference?.inAppEnabled !== false &&
      u.notificationPreference?.announcementAlerts !== false
  );

  if (recipients.length === 0) return;

  await tx.notification.createMany({
    data: recipients.map((r) => ({
      recipientId: r.id,
      type: 'ANNOUNCEMENT_PUBLISHED',
      title: `New announcement: ${announcement.title}`,
      body: `${announcement.category} (${announcement.priority})`,
      sourceType: 'Announcement',
      sourceId: announcement.id,
    })),
  });
}

export async function createAnnouncement(authContext, input) {
  await validateAudienceReferences(input.audiences);
  assertAuthorCanTargetAudiences(authContext, input.audiences);

  return prisma.announcement.create({
    data: {
      title: input.title,
      body: input.body,
      category: input.category,
      priority: input.priority,
      publishAt: input.publishAt || null,
      expiresAt: input.expiresAt || null,
      status: 'DRAFT',
      authorId: authContext.userId,
      audiences: {
        create: input.audiences.map((aud) => ({
          audienceType: aud.audienceType,
          departmentId: aud.departmentId || null,
          academicYear: aud.academicYear || null,
          clubId: aud.clubId || null,
        })),
      },
    },
    include: ANNOUNCEMENT_INCLUDE,
  });
}

export async function updateAnnouncement(authContext, announcementId, input) {
  const existing = await prisma.announcement.findUnique({
    where: { id: announcementId },
    include: { audiences: true },
  });
  if (!existing) {
    throw new AppError('Announcement not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  if (existing.authorId !== authContext.userId && !authContext.isSuperAdmin) {
    throw new AppError('You do not have permission to edit this announcement', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }

  if (existing.status !== 'DRAFT' && existing.status !== 'REJECTED') {
    throw new AppError('Only DRAFT or REJECTED announcements can be edited', {
      statusCode: 400,
      code: 'INVALID_STATUS_TRANSITION',
    });
  }

  if (input.audiences) {
    await validateAudienceReferences(input.audiences);
    assertAuthorCanTargetAudiences(authContext, input.audiences);
  }

  return prisma.$transaction(async (tx) => {
    if (input.audiences) {
      await tx.announcementAudience.deleteMany({ where: { announcementId } });
    }

    return tx.announcement.update({
      where: { id: announcementId },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.body !== undefined ? { body: input.body } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.priority !== undefined ? { priority: input.priority } : {}),
        ...(input.publishAt !== undefined ? { publishAt: input.publishAt } : {}),
        ...(input.expiresAt !== undefined ? { expiresAt: input.expiresAt } : {}),
        ...(input.audiences
          ? {
              audiences: {
                create: input.audiences.map((aud) => ({
                  audienceType: aud.audienceType,
                  departmentId: aud.departmentId || null,
                  academicYear: aud.academicYear || null,
                  clubId: aud.clubId || null,
                })),
              },
            }
          : {}),
      },
      include: ANNOUNCEMENT_INCLUDE,
    });
  });
}

export async function submitAnnouncement(authContext, announcementId) {
  const existing = await prisma.announcement.findUnique({ where: { id: announcementId } });
  if (!existing) {
    throw new AppError('Announcement not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  if (existing.authorId !== authContext.userId && !authContext.isSuperAdmin) {
    throw new AppError('Only the author can submit this announcement', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }

  if (existing.status !== 'DRAFT' && existing.status !== 'REJECTED') {
    throw new AppError('Only DRAFT or REJECTED announcements can be submitted for approval', {
      statusCode: 400,
      code: 'INVALID_STATUS_TRANSITION',
    });
  }

  return prisma.announcement.update({
    where: { id: announcementId },
    data: { status: 'PENDING_APPROVAL', rejectionReason: null },
    include: ANNOUNCEMENT_INCLUDE,
  });
}

export async function approveAnnouncement(
  authContext,
  announcementId,
  { publishNow = false } = {},
  meta = {}
) {
  const existing = await prisma.announcement.findUnique({
    where: { id: announcementId },
    include: { audiences: true },
  });
  if (!existing) {
    throw new AppError('Announcement not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  if (!canAdminApproveOrPublishScope(authContext, existing.audiences)) {
    throw new AppError('You do not have approval authority for this announcement audience', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }

  if (existing.status !== 'PENDING_APPROVAL') {
    throw new AppError('Only PENDING_APPROVAL announcements can be approved', {
      statusCode: 400,
      code: 'INVALID_STATUS_TRANSITION',
    });
  }

  if (publishNow && !authContext.hasPermission('ANNOUNCEMENT_PUBLISH')) {
    throw new AppError('You do not have permission to publish announcements directly', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }

  return prisma.$transaction(async (tx) => {
    const nextStatus = publishNow ? 'PUBLISHED' : 'APPROVED';
    const updated = await tx.announcement.update({
      where: { id: announcementId },
      data: {
        status: nextStatus,
        approverId: authContext.userId,
        rejectionReason: null,
        ...(publishNow && !existing.publishAt ? { publishAt: new Date() } : {}),
      },
      include: ANNOUNCEMENT_INCLUDE,
    });

    await recordAuditLog(
      {
        actorId: authContext.userId,
        action: publishNow ? 'ANNOUNCEMENT_PUBLISHED' : 'ANNOUNCEMENT_APPROVED',
        targetType: 'Announcement',
        targetId: announcementId,
        ipAddress: meta.ipAddress || null,
      },
      tx
    );

    if (publishNow) {
      await dispatchAnnouncementNotifications(tx, updated);
    }

    return updated;
  });
}

export async function rejectAnnouncement(authContext, announcementId, { reason }, meta = {}) {
  const existing = await prisma.announcement.findUnique({
    where: { id: announcementId },
    include: { audiences: true },
  });
  if (!existing) {
    throw new AppError('Announcement not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  if (!canAdminApproveOrPublishScope(authContext, existing.audiences)) {
    throw new AppError('You do not have approval authority for this announcement audience', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }

  if (existing.status !== 'PENDING_APPROVAL') {
    throw new AppError('Only PENDING_APPROVAL announcements can be rejected', {
      statusCode: 400,
      code: 'INVALID_STATUS_TRANSITION',
    });
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.announcement.update({
      where: { id: announcementId },
      data: {
        status: 'REJECTED',
        approverId: authContext.userId,
        rejectionReason: reason,
      },
      include: ANNOUNCEMENT_INCLUDE,
    });

    await recordAuditLog(
      {
        actorId: authContext.userId,
        action: 'ANNOUNCEMENT_REJECTED',
        targetType: 'Announcement',
        targetId: announcementId,
        metadata: { reason },
        ipAddress: meta.ipAddress || null,
      },
      tx
    );

    return updated;
  });
}

export async function publishAnnouncement(authContext, announcementId, meta = {}) {
  const existing = await prisma.announcement.findUnique({
    where: { id: announcementId },
    include: { audiences: true },
  });
  if (!existing) {
    throw new AppError('Announcement not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  const isAuthor = existing.authorId === authContext.userId;
  const canScopePublish = canAdminApproveOrPublishScope(authContext, existing.audiences);

  if (existing.status === 'APPROVED') {
    if (!isAuthor && !canScopePublish) {
      throw new AppError('You do not have permission to publish this announcement', {
        statusCode: 403,
        code: 'FORBIDDEN',
      });
    }
  } else if (existing.status === 'DRAFT') {
    if (!canScopePublish) {
      throw new AppError(
        'Draft announcements must be submitted for approval before publishing to this audience',
        {
          statusCode: 403,
          code: 'FORBIDDEN',
        }
      );
    }
  } else {
    throw new AppError('Only APPROVED or authorized DRAFT announcements can be published', {
      statusCode: 400,
      code: 'INVALID_STATUS_TRANSITION',
    });
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.announcement.update({
      where: { id: announcementId },
      data: {
        status: 'PUBLISHED',
        publishAt: existing.publishAt || new Date(),
        ...(existing.status === 'DRAFT' ? { approverId: authContext.userId } : {}),
      },
      include: ANNOUNCEMENT_INCLUDE,
    });

    await recordAuditLog(
      {
        actorId: authContext.userId,
        action: 'ANNOUNCEMENT_PUBLISHED',
        targetType: 'Announcement',
        targetId: announcementId,
        ipAddress: meta.ipAddress || null,
      },
      tx
    );

    await dispatchAnnouncementNotifications(tx, updated);

    return updated;
  });
}

export async function archiveAnnouncement(authContext, announcementId, meta = {}) {
  const existing = await prisma.announcement.findUnique({
    where: { id: announcementId },
    include: { audiences: true },
  });
  if (!existing) {
    throw new AppError('Announcement not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  const isAuthor = existing.authorId === authContext.userId;
  const canManageScope = canAdminApproveOrPublishScope(authContext, existing.audiences);
  if (!isAuthor && !canManageScope) {
    throw new AppError('You do not have permission to archive this announcement', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.announcement.update({
      where: { id: announcementId },
      data: { status: 'ARCHIVED' },
      include: ANNOUNCEMENT_INCLUDE,
    });

    await recordAuditLog(
      {
        actorId: authContext.userId,
        action: 'ANNOUNCEMENT_ARCHIVED',
        targetType: 'Announcement',
        targetId: announcementId,
        ipAddress: meta.ipAddress || null,
      },
      tx
    );

    return updated;
  });
}

export async function addAnnouncementAttachment(authContext, announcementId, file) {
  const existing = await prisma.announcement.findUnique({ where: { id: announcementId } });
  if (!existing) {
    throw new AppError('Announcement not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  if (existing.authorId !== authContext.userId && !authContext.isSuperAdmin) {
    throw new AppError('Only the author can attach files to this announcement', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }

  if (existing.status !== 'DRAFT' && existing.status !== 'REJECTED') {
    throw new AppError('Attachments can only be added while DRAFT or REJECTED', {
      statusCode: 400,
      code: 'INVALID_STATUS_TRANSITION',
    });
  }

  return prisma.$transaction(async (tx) => {
    const fileRecord = await saveUploadedAttachment(
      {
        buffer: file.buffer,
        originalName: file.originalname,
        declaredMime: file.mimetype,
        uploaderId: authContext.userId,
        folder: 'attachments',
      },
      tx
    );

    await tx.announcementAttachment.create({
      data: {
        announcementId,
        fileMetadataId: fileRecord.id,
      },
    });

    return tx.announcement.findUnique({
      where: { id: announcementId },
      include: ANNOUNCEMENT_INCLUDE,
    });
  });
}

export async function listAnnouncements(
  authContext,
  { scope, category, priority, search, page, limit }
) {
  const now = new Date();
  const baseFilters = {
    ...(category ? { category: { equals: category, mode: 'insensitive' } } : {}),
    ...(priority ? { priority } : {}),
    ...(search
      ? {
          OR: [
            { title: { contains: search, mode: 'insensitive' } },
            { body: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  if (scope === 'mine') {
    if (!authContext.hasPermission('ANNOUNCEMENT_CREATE')) {
      throw new AppError('Forbidden', { statusCode: 403, code: 'FORBIDDEN' });
    }
    const where = { ...baseFilters, authorId: authContext.userId };
    const skip = (page - 1) * limit;
    const [total, items] = await Promise.all([
      prisma.announcement.count({ where }),
      prisma.announcement.findMany({
        where,
        include: ANNOUNCEMENT_INCLUDE,
        orderBy: { updatedAt: 'desc' },
        skip,
        take: limit,
      }),
    ]);
    return { items, meta: { page, limit, total } };
  }

  if (scope === 'pending') {
    if (!authContext.hasPermission('ANNOUNCEMENT_APPROVE')) {
      throw new AppError('Forbidden', { statusCode: 403, code: 'FORBIDDEN' });
    }
    const candidates = await prisma.announcement.findMany({
      where: { ...baseFilters, status: 'PENDING_APPROVAL' },
      include: ANNOUNCEMENT_INCLUDE,
      orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
    });
    const visible = candidates.filter((a) =>
      canAdminApproveOrPublishScope(authContext, a.audiences)
    );
    const skip = (page - 1) * limit;
    return {
      items: visible.slice(skip, skip + limit),
      meta: { page, limit, total: visible.length },
    };
  }

  if (scope === 'all') {
    if (!authContext.isSuperAdmin) {
      throw new AppError('Only Super Administrators can list all announcements', {
        statusCode: 403,
        code: 'FORBIDDEN',
      });
    }
    const skip = (page - 1) * limit;
    const [total, items] = await Promise.all([
      prisma.announcement.count({ where: baseFilters }),
      prisma.announcement.findMany({
        where: baseFilters,
        include: ANNOUNCEMENT_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
    ]);
    return { items, meta: { page, limit, total } };
  }

  // Default 'feed': published & currently active announcements matching user's audience
  const publishedCandidates = await prisma.announcement.findMany({
    where: {
      ...baseFilters,
      status: 'PUBLISHED',
      AND: [
        { OR: [{ publishAt: null }, { publishAt: { lte: now } }] },
        { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
      ],
    },
    include: ANNOUNCEMENT_INCLUDE,
    orderBy: [{ priority: 'desc' }, { publishAt: 'desc' }, { createdAt: 'desc' }],
  });

  const userAudienceProfile = await getUserAudienceProfile(authContext.userId);
  const authorizedItems = publishedCandidates.filter((item) =>
    doesUserMatchAudiences(authContext, userAudienceProfile, item.audiences)
  );

  const skip = (page - 1) * limit;
  return {
    items: authorizedItems.slice(skip, skip + limit),
    meta: { page, limit, total: authorizedItems.length },
  };
}

export async function getAnnouncementById(authContext, announcementId) {
  const announcement = await prisma.announcement.findUnique({
    where: { id: announcementId },
    include: ANNOUNCEMENT_INCLUDE,
  });

  if (!announcement) {
    throw new AppError('Announcement not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  if (
    authContext.isSuperAdmin ||
    announcement.authorId === authContext.userId ||
    canAdminApproveOrPublishScope(authContext, announcement.audiences)
  ) {
    return announcement;
  }

  if (!isAnnouncementCurrentlyActive(announcement)) {
    throw new AppError('Announcement not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  const userAudienceProfile = await getUserAudienceProfile(authContext.userId);
  if (!doesUserMatchAudiences(authContext, userAudienceProfile, announcement.audiences)) {
    throw new AppError('Announcement not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  return announcement;
}
