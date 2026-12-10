import crypto from 'node:crypto';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../errors/AppError.js';
import { recordAuditLog } from '../../utils/audit.js';

const CLUB_INCLUDE = {
  department: { select: { id: true, name: true, code: true } },
  facultyAdvisor: { select: { id: true, name: true, email: true } },
  positions: { orderBy: { title: 'asc' } },
  _count: {
    select: {
      memberships: { where: { status: 'ACTIVE' } },
      clubEvents: true,
    },
  },
};

function getCoordinatorClubIds(authContext) {
  return authContext.roleAssignments
    .filter((ra) => ra.roleName === 'CLUB_COORDINATOR' && ra.clubId)
    .map((ra) => ra.clubId);
}

function canManageClub(authContext, clubId) {
  if (authContext.isSuperAdmin) return true;
  const coordClubIds = getCoordinatorClubIds(authContext);
  return coordClubIds.includes(clubId);
}

function makeSlug(name) {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 48);
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base || 'club'}-${suffix}`;
}

export async function createClub(authContext, input, meta = {}) {
  const existingName = await prisma.club.findFirst({
    where: { name: { equals: input.name, mode: 'insensitive' } },
  });
  if (existingName) {
    throw new AppError('A club with this name already exists', {
      statusCode: 409,
      code: 'CLUB_NAME_EXISTS',
    });
  }

  if (input.departmentId) {
    const dept = await prisma.department.findUnique({ where: { id: input.departmentId } });
    if (!dept) {
      throw new AppError('Department not found', { statusCode: 400, code: 'INVALID_DEPARTMENT' });
    }
  }

  if (input.facultyAdvisorId) {
    const advisor = await prisma.user.findUnique({ where: { id: input.facultyAdvisorId } });
    if (!advisor || advisor.accountStatus !== 'ACTIVE') {
      throw new AppError('Faculty advisor account not found or inactive', {
        statusCode: 400,
        code: 'INVALID_ADVISOR',
      });
    }
  }

  const isAutoApproved = authContext.hasPermission('CLUB_APPROVE');

  return prisma.$transaction(async (tx) => {
    const club = await tx.club.create({
      data: {
        name: input.name,
        slug: makeSlug(input.name),
        description: input.description,
        category: input.category,
        departmentId: input.departmentId || null,
        facultyAdvisorId: input.facultyAdvisorId || null,
        contactPolicy: input.contactPolicy || null,
        membershipRules: input.membershipRules || null,
        status: isAutoApproved ? 'ACTIVE' : 'PENDING',
      },
      include: CLUB_INCLUDE,
    });

    await recordAuditLog(
      {
        actorId: authContext.userId,
        action: isAutoApproved ? 'CLUB_CREATED_ACTIVE' : 'CLUB_PROPOSED',
        targetType: 'Club',
        targetId: club.id,
        metadata: { name: club.name },
        ipAddress: meta.ipAddress || null,
      },
      tx
    );

    return club;
  });
}

export async function approveClub(authContext, clubId, meta = {}) {
  const club = await prisma.club.findUnique({ where: { id: clubId } });
  if (!club) {
    throw new AppError('Club not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.club.update({
      where: { id: clubId },
      data: { status: 'ACTIVE' },
      include: CLUB_INCLUDE,
    });

    await recordAuditLog(
      {
        actorId: authContext.userId,
        action: 'CLUB_APPROVED',
        targetType: 'Club',
        targetId: clubId,
        ipAddress: meta.ipAddress || null,
      },
      tx
    );

    return updated;
  });
}

export async function updateClub(authContext, clubId, input) {
  const club = await prisma.club.findUnique({ where: { id: clubId } });
  if (!club) {
    throw new AppError('Club not found', { statusCode: 404, code: 'NOT_FOUND' });
  }
  if (!canManageClub(authContext, clubId)) {
    throw new AppError('You can only edit clubs you are assigned to coordinate', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }

  if (input.name && input.name.toLowerCase() !== club.name.toLowerCase()) {
    const conflict = await prisma.club.findFirst({
      where: { id: { not: clubId }, name: { equals: input.name, mode: 'insensitive' } },
    });
    if (conflict) {
      throw new AppError('Another club already uses this name', {
        statusCode: 409,
        code: 'CLUB_NAME_EXISTS',
      });
    }
  }

  return prisma.club.update({
    where: { id: clubId },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.contactPolicy !== undefined ? { contactPolicy: input.contactPolicy } : {}),
      ...(input.membershipRules !== undefined ? { membershipRules: input.membershipRules } : {}),
    },
    include: CLUB_INCLUDE,
  });
}

export async function assignCoordinator(authContext, clubId, { userId }, meta = {}) {
  const [club, targetUser, coordRole] = await Promise.all([
    prisma.club.findUnique({ where: { id: clubId } }),
    prisma.user.findUnique({ where: { id: userId } }),
    prisma.role.findUnique({ where: { name: 'CLUB_COORDINATOR' } }),
  ]);

  if (!club) {
    throw new AppError('Club not found', { statusCode: 404, code: 'NOT_FOUND' });
  }
  if (!targetUser || targetUser.accountStatus !== 'ACTIVE') {
    throw new AppError('Coordinator must be an ACTIVE user account', {
      statusCode: 400,
      code: 'INVALID_USER',
    });
  }
  if (!coordRole) {
    throw new AppError('CLUB_COORDINATOR role not configured', {
      statusCode: 500,
      code: 'ROLE_CONFIGURATION_ERROR',
    });
  }

  const existingAssignment = await prisma.userRole.findFirst({
    where: { userId, roleId: coordRole.id, clubId },
  });

  if (existingAssignment) {
    return { message: 'User is already assigned as coordinator for this club' };
  }

  await prisma.$transaction(async (tx) => {
    await tx.userRole.create({
      data: {
        userId,
        roleId: coordRole.id,
        clubId,
        assignedById: authContext.userId,
      },
    });

    await tx.clubMembership.upsert({
      where: { clubId_userId: { clubId, userId } },
      update: { status: 'ACTIVE', decidedAt: new Date(), reviewedById: authContext.userId },
      create: {
        clubId,
        userId,
        status: 'ACTIVE',
        decidedAt: new Date(),
        reviewedById: authContext.userId,
      },
    });

    await tx.notification.create({
      data: {
        recipientId: userId,
        type: 'CLUB_COORDINATOR_ASSIGNED',
        title: `Assigned as coordinator: ${club.name}`,
        body: 'You now have coordinator access to manage this club profile, applications, and events.',
        sourceType: 'Club',
        sourceId: clubId,
      },
    });

    await recordAuditLog(
      {
        actorId: authContext.userId,
        action: 'CLUB_COORDINATOR_ASSIGNED',
        targetType: 'Club',
        targetId: clubId,
        metadata: { assignedUserId: userId },
        ipAddress: meta.ipAddress || null,
      },
      tx
    );
  });

  return { message: 'Club coordinator assigned successfully' };
}

export async function listClubs(authContext, { scope, category, search, page, limit }) {
  const baseFilters = {
    ...(category ? { category: { equals: category, mode: 'insensitive' } } : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { description: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  let where;
  if (scope === 'mine') {
    const coordClubIds = getCoordinatorClubIds(authContext);
    where = {
      ...baseFilters,
      OR: [
        ...(coordClubIds.length > 0 ? [{ id: { in: coordClubIds } }] : []),
        {
          memberships: {
            some: { userId: authContext.userId, status: { in: ['ACTIVE', 'APPLIED'] } },
          },
        },
      ],
    };
  } else if (scope === 'pending') {
    if (!authContext.hasPermission('CLUB_APPROVE')) {
      throw new AppError('Forbidden', { statusCode: 403, code: 'FORBIDDEN' });
    }
    where = { ...baseFilters, status: 'PENDING' };
  } else if (scope === 'all') {
    if (!authContext.hasPermission('CLUB_APPROVE')) {
      throw new AppError('Forbidden', { statusCode: 403, code: 'FORBIDDEN' });
    }
    where = baseFilters;
  } else {
    where = { ...baseFilters, status: 'ACTIVE' };
  }

  const skip = (page - 1) * limit;
  const [total, clubs, myMemberships] = await Promise.all([
    prisma.club.count({ where }),
    prisma.club.findMany({
      where,
      include: CLUB_INCLUDE,
      orderBy: { name: 'asc' },
      skip,
      take: limit,
    }),
    prisma.clubMembership.findMany({
      where: { userId: authContext.userId },
      include: { position: { select: { id: true, title: true } } },
    }),
  ]);

  const memMap = new Map(myMemberships.map((m) => [m.clubId, m]));

  return {
    items: clubs.map((club) => ({
      ...club,
      memberCount: club._count.memberships,
      eventCount: club._count.clubEvents,
      canManage: canManageClub(authContext, club.id),
      myMembership: memMap.get(club.id) || null,
    })),
    meta: { page, limit, total },
  };
}

export async function getClubById(authContext, clubId) {
  const club = await prisma.club.findUnique({
    where: { id: clubId },
    include: {
      ...CLUB_INCLUDE,
      clubEvents: {
        include: {
          event: {
            select: {
              id: true,
              title: true,
              venue: true,
              startAt: true,
              endAt: true,
              status: true,
            },
          },
        },
        orderBy: { event: { startAt: 'desc' } },
        take: 10,
      },
    },
  });

  if (!club) {
    throw new AppError('Club not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  if (club.status !== 'ACTIVE' && !canManageClub(authContext, clubId)) {
    throw new AppError('Club not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  const myMembership = await prisma.clubMembership.findUnique({
    where: { clubId_userId: { clubId, userId: authContext.userId } },
    include: { position: { select: { id: true, title: true } } },
  });

  return {
    ...club,
    memberCount: club._count.memberships,
    eventCount: club._count.clubEvents,
    canManage: canManageClub(authContext, clubId),
    myMembership,
  };
}

export async function createClubPosition(authContext, clubId, input) {
  if (!canManageClub(authContext, clubId)) {
    throw new AppError('Forbidden', { statusCode: 403, code: 'FORBIDDEN' });
  }

  const existing = await prisma.clubPosition.findUnique({
    where: { clubId_title: { clubId, title: input.title } },
  });
  if (existing) {
    throw new AppError('A position with this title already exists in this club', {
      statusCode: 409,
      code: 'POSITION_EXISTS',
    });
  }

  return prisma.clubPosition.create({
    data: {
      clubId,
      title: input.title,
      description: input.description || null,
    },
  });
}

export async function applyForClub(authContext, clubId) {
  const club = await prisma.club.findUnique({ where: { id: clubId } });
  if (!club || club.status !== 'ACTIVE') {
    throw new AppError('Club not found or not accepting applications', {
      statusCode: 404,
      code: 'NOT_FOUND',
    });
  }

  const existing = await prisma.clubMembership.findUnique({
    where: { clubId_userId: { clubId, userId: authContext.userId } },
  });

  if (existing && (existing.status === 'ACTIVE' || existing.status === 'APPLIED')) {
    throw new AppError(
      existing.status === 'ACTIVE'
        ? 'You are already an active member of this club'
        : 'You already have a pending membership application for this club',
      { statusCode: 409, code: 'ALREADY_APPLIED' }
    );
  }

  const membership = existing
    ? await prisma.clubMembership.update({
        where: { id: existing.id },
        data: {
          status: 'APPLIED',
          positionId: null,
          reviewedById: null,
          appliedAt: new Date(),
          decidedAt: null,
        },
      })
    : await prisma.clubMembership.create({
        data: {
          clubId,
          userId: authContext.userId,
          status: 'APPLIED',
        },
      });

  return membership;
}

export async function listClubApplications(authContext, clubId) {
  if (!canManageClub(authContext, clubId)) {
    throw new AppError('You are not authorized to view applications for this club', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }

  return prisma.clubMembership.findMany({
    where: { clubId, status: 'APPLIED' },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          studentProfile: {
            select: {
              studentIdentifier: true,
              academicYear: true,
              programme: true,
              department: { select: { code: true, name: true } },
            },
          },
        },
      },
    },
    orderBy: { appliedAt: 'asc' },
  });
}

export async function decideApplication(
  authContext,
  clubId,
  applicationId,
  { decision, positionId = null },
  meta = {}
) {
  if (!canManageClub(authContext, clubId)) {
    throw new AppError('You are not authorized to decide applications for this club', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }

  const application = await prisma.clubMembership.findUnique({
    where: { id: applicationId },
    include: { club: true },
  });

  if (!application || application.clubId !== clubId) {
    throw new AppError('Membership application not found for this club', {
      statusCode: 404,
      code: 'NOT_FOUND',
    });
  }

  if (application.status !== 'APPLIED') {
    throw new AppError('Application has already been decided', {
      statusCode: 400,
      code: 'INVALID_STATUS_TRANSITION',
    });
  }

  let verifiedPosition = null;
  if (decision === 'ACCEPT' && positionId) {
    verifiedPosition = await prisma.clubPosition.findUnique({ where: { id: positionId } });
    if (!verifiedPosition || verifiedPosition.clubId !== clubId) {
      throw new AppError('Selected club position does not belong to this club', {
        statusCode: 400,
        code: 'INVALID_POSITION',
      });
    }
  }

  return prisma.$transaction(async (tx) => {
    const nextStatus = decision === 'ACCEPT' ? 'ACTIVE' : 'REJECTED';
    const updated = await tx.clubMembership.update({
      where: { id: applicationId },
      data: {
        status: nextStatus,
        positionId: decision === 'ACCEPT' ? positionId : null,
        reviewedById: authContext.userId,
        decidedAt: new Date(),
      },
      include: {
        user: { select: { id: true, name: true, email: true } },
        position: true,
      },
    });

    await tx.notification.create({
      data: {
        recipientId: application.userId,
        type: 'CLUB_APPLICATION_DECISION',
        title:
          decision === 'ACCEPT'
            ? `Accepted into ${application.club.name}`
            : `Application update: ${application.club.name}`,
        body:
          decision === 'ACCEPT'
            ? verifiedPosition
              ? `Welcome to ${application.club.name} (${verifiedPosition.title}).`
              : `Your membership application for ${application.club.name} was accepted.`
            : `Your membership application for ${application.club.name} was not accepted at this time.`,
        sourceType: 'Club',
        sourceId: clubId,
      },
    });

    if (decision === 'ACCEPT') {
      await tx.activityRecord.create({
        data: {
          userId: application.userId,
          activityType: 'CLUB_JOINED',
          referenceType: 'Club',
          referenceId: clubId,
          summary: `Joined club: ${application.club.name}`,
        },
      });

      if (verifiedPosition) {
        await tx.studentAchievement.create({
          data: {
            userId: application.userId,
            title: `${verifiedPosition.title} — ${application.club.name}`,
            description: `Verified club leadership position in ${application.club.name}`,
            category: 'Club Leadership',
            sourceType: 'Club',
            sourceId: clubId,
            issuerId: authContext.userId,
            verificationStatus: 'VERIFIED',
            isPublic: true,
          },
        });
      }
    }

    await recordAuditLog(
      {
        actorId: authContext.userId,
        action: `CLUB_APPLICATION_${decision}`,
        targetType: 'ClubMembership',
        targetId: applicationId,
        metadata: { clubId, applicantId: application.userId },
        ipAddress: meta.ipAddress || null,
      },
      tx
    );

    return updated;
  });
}

export async function listClubMembers(authContext, clubId) {
  const club = await prisma.club.findUnique({ where: { id: clubId } });
  if (!club) {
    throw new AppError('Club not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  const isMember = await prisma.clubMembership.findFirst({
    where: { clubId, userId: authContext.userId, status: 'ACTIVE' },
  });

  if (
    !canManageClub(authContext, clubId) &&
    !isMember &&
    club.facultyAdvisorId !== authContext.userId
  ) {
    throw new AppError('Only active club members or coordinators can view the member roster', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }

  return prisma.clubMembership.findMany({
    where: { clubId, status: 'ACTIVE' },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          studentProfile: {
            select: {
              academicYear: true,
              programme: true,
              department: { select: { code: true } },
            },
          },
        },
      },
      position: { select: { id: true, title: true } },
    },
    orderBy: { decidedAt: 'asc' },
  });
}

export async function updateClubMember(authContext, clubId, membershipId, input) {
  if (!canManageClub(authContext, clubId)) {
    throw new AppError('Forbidden', { statusCode: 403, code: 'FORBIDDEN' });
  }

  const membership = await prisma.clubMembership.findUnique({
    where: { id: membershipId },
    include: { club: true },
  });
  if (!membership || membership.clubId !== clubId) {
    throw new AppError('Membership record not found for this club', {
      statusCode: 404,
      code: 'NOT_FOUND',
    });
  }

  let verifiedPosition = null;
  if (input.positionId) {
    verifiedPosition = await prisma.clubPosition.findUnique({ where: { id: input.positionId } });
    if (!verifiedPosition || verifiedPosition.clubId !== clubId) {
      throw new AppError('Position does not belong to this club', {
        statusCode: 400,
        code: 'INVALID_POSITION',
      });
    }
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.clubMembership.update({
      where: { id: membershipId },
      data: {
        ...(input.positionId !== undefined ? { positionId: input.positionId } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
      },
      include: {
        user: { select: { id: true, name: true, email: true } },
        position: { select: { id: true, title: true } },
      },
    });

    if (verifiedPosition) {
      await tx.studentAchievement.create({
        data: {
          userId: membership.userId,
          title: `${verifiedPosition.title} — ${membership.club.name}`,
          description: `Verified club position in ${membership.club.name}`,
          category: 'Club Leadership',
          sourceType: 'Club',
          sourceId: clubId,
          issuerId: authContext.userId,
          verificationStatus: 'VERIFIED',
          isPublic: true,
        },
      });
    }

    return updated;
  });
}
