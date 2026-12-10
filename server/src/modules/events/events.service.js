import crypto from 'node:crypto';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../errors/AppError.js';
import { recordAuditLog } from '../../utils/audit.js';
import { saveUploadedImage } from '../../utils/storage.js';

const CHECKIN_EARLY_GRACE_MS = 2 * 60 * 60 * 1000; // 2 hours before startAt
const CHECKIN_LATE_GRACE_MS = 2 * 60 * 60 * 1000; // 2 hours after endAt

const EVENT_INCLUDE = {
  organizer: { select: { id: true, name: true, email: true } },
  approver: { select: { id: true, name: true, email: true } },
  department: { select: { id: true, name: true, code: true } },
  posterFile: { select: { id: true, url: true, originalName: true } },
  clubEvent: {
    include: {
      club: { select: { id: true, name: true, slug: true } },
    },
  },
};

function getRoleScopedIds(authContext, roleName, field) {
  return authContext.roleAssignments
    .filter((ra) => ra.roleName === roleName && ra[field])
    .map((ra) => ra[field]);
}

function canManageEvent(authContext, event) {
  if (authContext.isSuperAdmin) return true;
  if (event.organizerId === authContext.userId) return true;

  if (event.clubEvent?.clubId) {
    const coordClubIds = getRoleScopedIds(authContext, 'CLUB_COORDINATOR', 'clubId');
    if (coordClubIds.includes(event.clubEvent.clubId)) return true;
  }

  if (event.departmentId) {
    const deptAdminIds = getRoleScopedIds(authContext, 'DEPARTMENT_ADMIN', 'departmentId');
    if (deptAdminIds.includes(event.departmentId)) return true;
  }

  return false;
}

function canApproveEventScope(authContext, event) {
  if (authContext.isSuperAdmin) return true;
  if (!authContext.roles.includes('DEPARTMENT_ADMIN')) return false;
  if (!event.departmentId) return false;

  const deptAdminIds = getRoleScopedIds(authContext, 'DEPARTMENT_ADMIN', 'departmentId');
  return deptAdminIds.includes(event.departmentId);
}

async function getUserEligibilityContext(userId) {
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

export function evaluateEligibility(authContext, userEligibilityCtx, event) {
  const rules = event.eligibilityJson;
  if (!rules || typeof rules !== 'object') {
    return { eligible: true, reason: null };
  }

  if (Array.isArray(rules.departmentIds) && rules.departmentIds.length > 0) {
    if (!authContext.departmentId || !rules.departmentIds.includes(authContext.departmentId)) {
      return { eligible: false, reason: 'Restricted to specific departments' };
    }
  }

  if (Array.isArray(rules.academicYears) && rules.academicYears.length > 0) {
    const yr = userEligibilityCtx.studentProfile?.academicYear;
    if (!yr || !rules.academicYears.includes(yr)) {
      return { eligible: false, reason: 'Restricted to specific academic years' };
    }
  }

  if (rules.clubOnly && event.clubEvent?.clubId) {
    const isCoord = getRoleScopedIds(authContext, 'CLUB_COORDINATOR', 'clubId').includes(
      event.clubEvent.clubId
    );
    if (!userEligibilityCtx.activeClubIds.has(event.clubEvent.clubId) && !isCoord) {
      return { eligible: false, reason: 'Restricted to active members of the hosting club' };
    }
  }

  return { eligible: true, reason: null };
}

async function enrichEvents(events, authContext, userEligibilityCtx) {
  if (events.length === 0) return [];
  const eventIds = events.map((e) => e.id);

  const [regCounts, myRegs] = await Promise.all([
    prisma.eventRegistration.groupBy({
      by: ['eventId', 'status'],
      where: { eventId: { in: eventIds }, status: { in: ['REGISTERED', 'WAITLISTED'] } },
      _count: { _all: true },
    }),
    prisma.eventRegistration.findMany({
      where: { eventId: { in: eventIds }, userId: authContext.userId },
      include: { attendance: true },
    }),
  ]);

  const countMap = new Map();
  for (const row of regCounts) {
    const entry = countMap.get(row.eventId) || { registered: 0, waitlisted: 0 };
    if (row.status === 'REGISTERED') entry.registered = row._count._all;
    if (row.status === 'WAITLISTED') entry.waitlisted = row._count._all;
    countMap.set(row.eventId, entry);
  }

  const myRegMap = new Map(myRegs.map((r) => [r.eventId, r]));

  return events.map((event) => {
    const counts = countMap.get(event.id) || { registered: 0, waitlisted: 0 };
    const myReg = myRegMap.get(event.id) || null;
    const eligibility = evaluateEligibility(authContext, userEligibilityCtx, event);

    return {
      ...event,
      registeredCount: counts.registered,
      waitlistedCount: counts.waitlisted,
      remainingCapacity: Math.max(0, event.capacity - counts.registered),
      isEligible: eligibility.eligible,
      eligibilityReason: eligibility.reason,
      canManage: canManageEvent(authContext, event),
      myRegistration: myReg
        ? {
            id: myReg.id,
            status: myReg.status,
            checkInToken:
              myReg.status === 'REGISTERED' && !myReg.tokenRevoked ? myReg.checkInToken : null,
            checkedInAt: myReg.attendance?.checkedInAt || null,
          }
        : null,
    };
  });
}

export async function createEvent(authContext, input) {
  let effectiveDeptId = input.departmentId || null;

  if (input.clubId) {
    const club = await prisma.club.findUnique({ where: { id: input.clubId } });
    if (!club || club.status !== 'ACTIVE') {
      throw new AppError('Selected club was not found or is inactive', {
        statusCode: 400,
        code: 'INVALID_CLUB',
      });
    }

    const coordClubIds = getRoleScopedIds(authContext, 'CLUB_COORDINATOR', 'clubId');
    const deptAdminIds = getRoleScopedIds(authContext, 'DEPARTMENT_ADMIN', 'departmentId');
    const allowedClub =
      authContext.isSuperAdmin ||
      coordClubIds.includes(input.clubId) ||
      (club.departmentId && deptAdminIds.includes(club.departmentId));

    if (!allowedClub) {
      throw new AppError('You can only create club events for clubs you coordinate', {
        statusCode: 403,
        code: 'FORBIDDEN',
      });
    }

    if (!effectiveDeptId && club.departmentId) {
      effectiveDeptId = club.departmentId;
    }
  } else if (
    !authContext.isSuperAdmin &&
    !authContext.roles.includes('FACULTY') &&
    !authContext.roles.includes('DEPARTMENT_ADMIN')
  ) {
    throw new AppError('Club coordinators must link events to an assigned club', {
      statusCode: 403,
      code: 'CLUB_SCOPE_REQUIRED',
    });
  }

  if (effectiveDeptId) {
    const dept = await prisma.department.findUnique({ where: { id: effectiveDeptId } });
    if (!dept) {
      throw new AppError('Selected department does not exist', {
        statusCode: 400,
        code: 'INVALID_DEPARTMENT',
      });
    }
    if (
      !authContext.isSuperAdmin &&
      authContext.roles.includes('DEPARTMENT_ADMIN') &&
      !authContext.roles.includes('FACULTY')
    ) {
      const deptAdminIds = getRoleScopedIds(authContext, 'DEPARTMENT_ADMIN', 'departmentId');
      if (!deptAdminIds.includes(effectiveDeptId)) {
        throw new AppError('You cannot create events for another department', {
          statusCode: 403,
          code: 'FORBIDDEN',
        });
      }
    }
  }

  return prisma.$transaction(async (tx) => {
    const event = await tx.event.create({
      data: {
        title: input.title,
        description: input.description,
        category: input.category,
        venue: input.venue,
        organizerId: authContext.userId,
        departmentId: effectiveDeptId,
        rules: input.rules || null,
        eligibilityJson: input.eligibilityJson || undefined,
        capacity: input.capacity,
        waitlistEnabled: input.waitlistEnabled,
        startAt: input.startAt,
        endAt: input.endAt,
        registrationDeadline: input.registrationDeadline,
        status: 'DRAFT',
        ...(input.clubId
          ? {
              clubEvent: {
                create: { clubId: input.clubId },
              },
            }
          : {}),
      },
      include: EVENT_INCLUDE,
    });

    return event;
  });
}

export async function updateEvent(authContext, eventId, input) {
  const existing = await prisma.event.findUnique({
    where: { id: eventId },
    include: { clubEvent: true },
  });
  if (!existing) {
    throw new AppError('Event not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  if (!canManageEvent(authContext, existing)) {
    throw new AppError('You do not have permission to edit this event', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }

  if (existing.status !== 'DRAFT' && existing.status !== 'REJECTED') {
    throw new AppError('Only DRAFT or REJECTED events can be edited', {
      statusCode: 400,
      code: 'INVALID_STATUS_TRANSITION',
    });
  }

  const nextStart = input.startAt || existing.startAt;
  const nextEnd = input.endAt || existing.endAt;
  const nextDeadline = input.registrationDeadline || existing.registrationDeadline;
  if (nextEnd <= nextStart) {
    throw new AppError('Event end time must be after start time', {
      statusCode: 400,
      code: 'INVALID_DATES',
    });
  }
  if (nextDeadline > nextEnd) {
    throw new AppError('Registration deadline cannot be after event end time', {
      statusCode: 400,
      code: 'INVALID_DATES',
    });
  }

  return prisma.event.update({
    where: { id: eventId },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.venue !== undefined ? { venue: input.venue } : {}),
      ...(input.departmentId !== undefined ? { departmentId: input.departmentId } : {}),
      ...(input.rules !== undefined ? { rules: input.rules } : {}),
      ...(input.eligibilityJson !== undefined ? { eligibilityJson: input.eligibilityJson } : {}),
      ...(input.capacity !== undefined ? { capacity: input.capacity } : {}),
      ...(input.waitlistEnabled !== undefined ? { waitlistEnabled: input.waitlistEnabled } : {}),
      ...(input.startAt !== undefined ? { startAt: input.startAt } : {}),
      ...(input.endAt !== undefined ? { endAt: input.endAt } : {}),
      ...(input.registrationDeadline !== undefined
        ? { registrationDeadline: input.registrationDeadline }
        : {}),
    },
    include: EVENT_INCLUDE,
  });
}

export async function uploadEventPoster(authContext, eventId, file) {
  const existing = await prisma.event.findUnique({
    where: { id: eventId },
    include: { clubEvent: true },
  });
  if (!existing) {
    throw new AppError('Event not found', { statusCode: 404, code: 'NOT_FOUND' });
  }
  if (!canManageEvent(authContext, existing)) {
    throw new AppError('Forbidden', { statusCode: 403, code: 'FORBIDDEN' });
  }

  return prisma.$transaction(async (tx) => {
    const fileRecord = await saveUploadedImage(
      {
        buffer: file.buffer,
        originalName: file.originalname,
        declaredMime: file.mimetype,
        uploaderId: authContext.userId,
        folder: 'avatars', // Served cleanly from /api/v1/files/avatars/:file
      },
      tx
    );

    return tx.event.update({
      where: { id: eventId },
      data: { posterFileId: fileRecord.id },
      include: EVENT_INCLUDE,
    });
  });
}

export async function submitEvent(authContext, eventId) {
  const existing = await prisma.event.findUnique({
    where: { id: eventId },
    include: { clubEvent: true },
  });
  if (!existing) {
    throw new AppError('Event not found', { statusCode: 404, code: 'NOT_FOUND' });
  }
  if (!canManageEvent(authContext, existing)) {
    throw new AppError('Forbidden', { statusCode: 403, code: 'FORBIDDEN' });
  }
  if (existing.status !== 'DRAFT' && existing.status !== 'REJECTED') {
    throw new AppError('Only DRAFT or REJECTED events can be submitted', {
      statusCode: 400,
      code: 'INVALID_STATUS_TRANSITION',
    });
  }

  return prisma.event.update({
    where: { id: eventId },
    data: { status: 'PENDING_APPROVAL', rejectionReason: null },
    include: EVENT_INCLUDE,
  });
}

export async function approveEvent(authContext, eventId, meta = {}) {
  const existing = await prisma.event.findUnique({
    where: { id: eventId },
    include: { clubEvent: true },
  });
  if (!existing) {
    throw new AppError('Event not found', { statusCode: 404, code: 'NOT_FOUND' });
  }
  if (!canApproveEventScope(authContext, existing)) {
    throw new AppError('You do not have approval authority for this event', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }
  if (existing.status !== 'PENDING_APPROVAL' && existing.status !== 'DRAFT') {
    throw new AppError('Only DRAFT or PENDING_APPROVAL events can be approved', {
      statusCode: 400,
      code: 'INVALID_STATUS_TRANSITION',
    });
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.event.update({
      where: { id: eventId },
      data: {
        status: 'PUBLISHED',
        approverId: authContext.userId,
        rejectionReason: null,
      },
      include: EVENT_INCLUDE,
    });

    await recordAuditLog(
      {
        actorId: authContext.userId,
        action: 'EVENT_APPROVED_PUBLISHED',
        targetType: 'Event',
        targetId: eventId,
        ipAddress: meta.ipAddress || null,
      },
      tx
    );

    return updated;
  });
}

export async function rejectEvent(authContext, eventId, { reason }, meta = {}) {
  const existing = await prisma.event.findUnique({
    where: { id: eventId },
    include: { clubEvent: true },
  });
  if (!existing) {
    throw new AppError('Event not found', { statusCode: 404, code: 'NOT_FOUND' });
  }
  if (!canApproveEventScope(authContext, existing)) {
    throw new AppError('You do not have approval authority for this event', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }
  if (existing.status !== 'PENDING_APPROVAL') {
    throw new AppError('Only PENDING_APPROVAL events can be rejected', {
      statusCode: 400,
      code: 'INVALID_STATUS_TRANSITION',
    });
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.event.update({
      where: { id: eventId },
      data: {
        status: 'REJECTED',
        approverId: authContext.userId,
        rejectionReason: reason,
      },
      include: EVENT_INCLUDE,
    });

    await recordAuditLog(
      {
        actorId: authContext.userId,
        action: 'EVENT_REJECTED',
        targetType: 'Event',
        targetId: eventId,
        metadata: { reason },
        ipAddress: meta.ipAddress || null,
      },
      tx
    );

    return updated;
  });
}

export async function cancelEvent(authContext, eventId, meta = {}) {
  const existing = await prisma.event.findUnique({
    where: { id: eventId },
    include: { clubEvent: true },
  });
  if (!existing) {
    throw new AppError('Event not found', { statusCode: 404, code: 'NOT_FOUND' });
  }
  if (!canManageEvent(authContext, existing) && !canApproveEventScope(authContext, existing)) {
    throw new AppError('Forbidden', { statusCode: 403, code: 'FORBIDDEN' });
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.event.update({
      where: { id: eventId },
      data: { status: 'CANCELLED' },
      include: EVENT_INCLUDE,
    });

    await tx.eventRegistration.updateMany({
      where: { eventId, status: { in: ['REGISTERED', 'WAITLISTED'] } },
      data: { tokenRevoked: true },
    });

    await recordAuditLog(
      {
        actorId: authContext.userId,
        action: 'EVENT_CANCELLED',
        targetType: 'Event',
        targetId: eventId,
        ipAddress: meta.ipAddress || null,
      },
      tx
    );

    return updated;
  });
}

export async function listEvents(
  authContext,
  { scope, category, search, upcomingOnly, page, limit }
) {
  const now = new Date();
  const baseFilters = {
    ...(category ? { category: { equals: category, mode: 'insensitive' } } : {}),
    ...(upcomingOnly ? { endAt: { gt: now } } : {}),
    ...(search
      ? {
          OR: [
            { title: { contains: search, mode: 'insensitive' } },
            { description: { contains: search, mode: 'insensitive' } },
            { venue: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  let where;
  if (scope === 'mine') {
    const coordClubIds = getRoleScopedIds(authContext, 'CLUB_COORDINATOR', 'clubId');
    where = {
      ...baseFilters,
      OR: [
        { organizerId: authContext.userId },
        ...(coordClubIds.length > 0 ? [{ clubEvent: { clubId: { in: coordClubIds } } }] : []),
      ],
    };
  } else if (scope === 'pending') {
    if (!authContext.hasPermission('EVENT_APPROVE')) {
      throw new AppError('Forbidden', { statusCode: 403, code: 'FORBIDDEN' });
    }
    const deptAdminIds = getRoleScopedIds(authContext, 'DEPARTMENT_ADMIN', 'departmentId');
    where = {
      ...baseFilters,
      status: 'PENDING_APPROVAL',
      ...(!authContext.isSuperAdmin ? { departmentId: { in: deptAdminIds } } : {}),
    };
  } else if (scope === 'all') {
    if (!authContext.isSuperAdmin) {
      throw new AppError('Only Super Administrators can list all events', {
        statusCode: 403,
        code: 'FORBIDDEN',
      });
    }
    where = baseFilters;
  } else {
    where = {
      ...baseFilters,
      status: { in: ['PUBLISHED', 'COMPLETED'] },
    };
  }

  const skip = (page - 1) * limit;
  const [total, rawEvents, userEligibilityCtx] = await Promise.all([
    prisma.event.count({ where }),
    prisma.event.findMany({
      where,
      include: EVENT_INCLUDE,
      orderBy: { startAt: 'asc' },
      skip,
      take: limit,
    }),
    getUserEligibilityContext(authContext.userId),
  ]);

  const items = await enrichEvents(rawEvents, authContext, userEligibilityCtx);
  return { items, meta: { page, limit, total } };
}

export async function getEventById(authContext, eventId) {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: EVENT_INCLUDE,
  });
  if (!event) {
    throw new AppError('Event not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  const visibleUnpublished =
    canManageEvent(authContext, event) || canApproveEventScope(authContext, event);
  if (!visibleUnpublished && event.status !== 'PUBLISHED' && event.status !== 'COMPLETED') {
    throw new AppError('Event not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  const userEligibilityCtx = await getUserEligibilityContext(authContext.userId);
  const [enriched] = await enrichEvents([event], authContext, userEligibilityCtx);
  return enriched;
}

export async function registerForEvent(authContext, eventId) {
  const userEligibilityCtx = await getUserEligibilityContext(authContext.userId);
  const now = new Date();

  const registration = await prisma.$transaction(async (tx) => {
    // Row-level lock on Event prevents capacity overbooking under simultaneous registrations
    const lockedRows = await tx.$queryRaw`
      SELECT id, title, capacity, "waitlistEnabled", status, "registrationDeadline", "endAt", "eligibilityJson"
      FROM "Event"
      WHERE id = ${eventId}
      FOR UPDATE
    `;

    const lockedEvent = lockedRows[0];
    if (!lockedEvent) {
      throw new AppError('Event not found', { statusCode: 404, code: 'NOT_FOUND' });
    }

    if (lockedEvent.status !== 'PUBLISHED') {
      throw new AppError('Event is not open for registration', {
        statusCode: 400,
        code: 'EVENT_NOT_OPEN',
      });
    }

    if (now > new Date(lockedEvent.registrationDeadline)) {
      throw new AppError('Registration deadline has passed', {
        statusCode: 400,
        code: 'REGISTRATION_CLOSED',
      });
    }

    const clubEvent = await tx.clubEvent.findUnique({ where: { eventId } });
    const eligibility = evaluateEligibility(authContext, userEligibilityCtx, {
      ...lockedEvent,
      clubEvent,
    });
    if (!eligibility.eligible) {
      throw new AppError(eligibility.reason || 'You are not eligible for this event', {
        statusCode: 403,
        code: 'INELIGIBLE_FOR_EVENT',
      });
    }

    const existingReg = await tx.eventRegistration.findUnique({
      where: { eventId_userId: { eventId, userId: authContext.userId } },
    });

    if (existingReg && existingReg.status !== 'CANCELLED') {
      throw new AppError('You are already registered for this event', {
        statusCode: 409,
        code: 'ALREADY_REGISTERED',
      });
    }

    const registeredCount = await tx.eventRegistration.count({
      where: { eventId, status: 'REGISTERED' },
    });

    let nextStatus;
    let tokenRevoked = false;
    if (registeredCount < lockedEvent.capacity) {
      nextStatus = 'REGISTERED';
    } else if (lockedEvent.waitlistEnabled) {
      nextStatus = 'WAITLISTED';
      tokenRevoked = true;
    } else {
      throw new AppError('Event capacity is full', {
        statusCode: 409,
        code: 'EVENT_CAPACITY_FULL',
      });
    }

    const checkInToken = crypto.randomBytes(24).toString('hex');
    const tokenExpiresAt = new Date(new Date(lockedEvent.endAt).getTime() + CHECKIN_LATE_GRACE_MS);

    const saved = existingReg
      ? await tx.eventRegistration.update({
          where: { id: existingReg.id },
          data: {
            status: nextStatus,
            checkInToken,
            tokenExpiresAt,
            tokenRevoked,
            registeredAt: now,
          },
        })
      : await tx.eventRegistration.create({
          data: {
            eventId,
            userId: authContext.userId,
            status: nextStatus,
            checkInToken,
            tokenExpiresAt,
            tokenRevoked,
          },
        });

    await tx.notification.create({
      data: {
        recipientId: authContext.userId,
        type: 'EVENT_REGISTRATION',
        title:
          nextStatus === 'REGISTERED'
            ? `Registration confirmed: ${lockedEvent.title}`
            : `Waitlisted: ${lockedEvent.title}`,
        body:
          nextStatus === 'REGISTERED'
            ? 'Your unique QR check-in pass is ready under My Registrations.'
            : 'You have been placed on the waitlist and will be notified if a spot opens.',
        sourceType: 'Event',
        sourceId: eventId,
      },
    });

    return saved;
  });

  return {
    id: registration.id,
    eventId: registration.eventId,
    status: registration.status,
    checkInToken: registration.status === 'REGISTERED' ? registration.checkInToken : null,
    tokenExpiresAt: registration.tokenExpiresAt,
  };
}

export async function cancelRegistration(authContext, eventId) {
  return prisma.$transaction(async (tx) => {
    const lockedRows = await tx.$queryRaw`
      SELECT id, title, capacity, "waitlistEnabled", status, "endAt"
      FROM "Event"
      WHERE id = ${eventId}
      FOR UPDATE
    `;
    const lockedEvent = lockedRows[0];
    if (!lockedEvent) {
      throw new AppError('Event not found', { statusCode: 404, code: 'NOT_FOUND' });
    }

    const existingReg = await tx.eventRegistration.findUnique({
      where: { eventId_userId: { eventId, userId: authContext.userId } },
      include: { attendance: true },
    });

    if (!existingReg || existingReg.status === 'CANCELLED') {
      throw new AppError('Active registration not found', {
        statusCode: 404,
        code: 'NOT_FOUND',
      });
    }

    if (existingReg.attendance) {
      throw new AppError('Cannot cancel registration after check-in', {
        statusCode: 400,
        code: 'ALREADY_CHECKED_IN',
      });
    }

    const wasRegistered = existingReg.status === 'REGISTERED';

    await tx.eventRegistration.update({
      where: { id: existingReg.id },
      data: { status: 'CANCELLED', tokenRevoked: true },
    });

    if (wasRegistered && lockedEvent.waitlistEnabled) {
      const nextWaitlisted = await tx.eventRegistration.findFirst({
        where: { eventId, status: 'WAITLISTED' },
        orderBy: { registeredAt: 'asc' },
      });

      if (nextWaitlisted) {
        await tx.eventRegistration.update({
          where: { id: nextWaitlisted.id },
          data: {
            status: 'REGISTERED',
            checkInToken: crypto.randomBytes(24).toString('hex'),
            tokenExpiresAt: new Date(new Date(lockedEvent.endAt).getTime() + CHECKIN_LATE_GRACE_MS),
            tokenRevoked: false,
          },
        });

        await tx.notification.create({
          data: {
            recipientId: nextWaitlisted.userId,
            type: 'EVENT_WAITLIST_PROMOTED',
            title: `Spot confirmed: ${lockedEvent.title}`,
            body: 'A seat opened up and your registration has been promoted from the waitlist.',
            sourceType: 'Event',
            sourceId: eventId,
          },
        });
      }
    }

    return { message: 'Registration cancelled' };
  });
}

export async function getEventRegistrations(authContext, eventId) {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: { clubEvent: true },
  });
  if (!event) {
    throw new AppError('Event not found', { statusCode: 404, code: 'NOT_FOUND' });
  }
  if (!canManageEvent(authContext, event)) {
    throw new AppError('You are not authorized to view registrations for this event', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }

  const [registrations, certificates] = await Promise.all([
    prisma.eventRegistration.findMany({
      where: { eventId },
      include: {
        user: { select: { id: true, name: true, email: true } },
        attendance: {
          include: {
            checkedInBy: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { registeredAt: 'asc' },
    }),
    prisma.eventCertificate.findMany({
      where: { eventId },
      select: { userId: true, certificateCode: true, issuedAt: true },
    }),
  ]);

  const certByUser = new Map(certificates.map((c) => [c.userId, c]));

  return registrations.map((r) => ({
    id: r.id,
    user: r.user,
    status: r.status,
    registeredAt: r.registeredAt,
    checkedInAt: r.attendance?.checkedInAt || null,
    checkedInBy: r.attendance?.checkedInBy || null,
    certificate: certByUser.get(r.userId) || null,
  }));
}

export async function checkInParticipant(authContext, eventId, { token }) {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: { clubEvent: true },
  });
  if (!event) {
    throw new AppError('Event not found', { statusCode: 404, code: 'NOT_FOUND' });
  }
  if (!canManageEvent(authContext, event)) {
    throw new AppError('You are not authorized to perform QR check-in for this event', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }

  if (event.status !== 'PUBLISHED') {
    throw new AppError('Check-in is only available for published events', {
      statusCode: 400,
      code: 'EVENT_NOT_ACTIVE',
    });
  }

  const now = new Date();
  const windowStart = new Date(event.startAt.getTime() - CHECKIN_EARLY_GRACE_MS);
  const windowEnd = new Date(event.endAt.getTime() + CHECKIN_LATE_GRACE_MS);

  if (now < windowStart || now > windowEnd) {
    throw new AppError('Check-in is outside the valid event time window', {
      statusCode: 400,
      code: 'OUTSIDE_CHECKIN_WINDOW',
    });
  }

  return prisma.$transaction(async (tx) => {
    const registration = await tx.eventRegistration.findUnique({
      where: { checkInToken: token },
      include: {
        user: { select: { id: true, name: true, email: true } },
        attendance: true,
      },
    });

    if (!registration || registration.eventId !== eventId) {
      throw new AppError('Invalid check-in QR token for this event', {
        statusCode: 400,
        code: 'INVALID_CHECKIN_TOKEN',
      });
    }

    if (registration.status !== 'REGISTERED' || registration.tokenRevoked) {
      throw new AppError('This check-in token is revoked or not active', {
        statusCode: 400,
        code: 'TOKEN_REVOKED',
      });
    }

    if (registration.tokenExpiresAt && registration.tokenExpiresAt <= now) {
      throw new AppError('Check-in token has expired', {
        statusCode: 400,
        code: 'TOKEN_EXPIRED',
      });
    }

    if (registration.attendance) {
      throw new AppError('Participant has already been checked in', {
        statusCode: 409,
        code: 'ALREADY_CHECKED_IN',
      });
    }

    const attendance = await tx.eventAttendance.create({
      data: {
        eventId,
        registrationId: registration.id,
        checkedInById: authContext.userId,
        checkedInAt: now,
      },
    });

    await tx.activityRecord.create({
      data: {
        userId: registration.userId,
        activityType: 'EVENT_ATTENDED',
        referenceType: 'Event',
        referenceId: eventId,
        summary: `Attended event: ${event.title}`,
        occurredAt: now,
      },
    });

    return {
      attendanceId: attendance.id,
      checkedInAt: attendance.checkedInAt,
      participant: registration.user,
    };
  });
}

export async function issueEventCertificates(authContext, eventId, { userIds } = {}) {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: { clubEvent: true },
  });
  if (!event) {
    throw new AppError('Event not found', { statusCode: 404, code: 'NOT_FOUND' });
  }
  if (!canManageEvent(authContext, event)) {
    throw new AppError('You are not authorized to issue certificates for this event', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }

  return prisma.$transaction(async (tx) => {
    const attendances = await tx.eventAttendance.findMany({
      where: { eventId },
      include: {
        registration: { select: { userId: true } },
      },
    });

    const attendedUserIds = new Set(attendances.map((a) => a.registration.userId));
    const targetUserIds = userIds?.length
      ? userIds.filter((uid) => attendedUserIds.has(uid))
      : [...attendedUserIds];

    if (userIds?.length && targetUserIds.length !== userIds.length) {
      throw new AppError(
        'Certificates can only be issued to participants with verified attendance',
        {
          statusCode: 400,
          code: 'ATTENDANCE_REQUIRED',
        }
      );
    }

    if (targetUserIds.length === 0) {
      return { issuedCount: 0, certificates: [] };
    }

    const existingCerts = await tx.eventCertificate.findMany({
      where: { eventId, userId: { in: targetUserIds } },
      select: { userId: true },
    });
    const alreadyIssued = new Set(existingCerts.map((c) => c.userId));

    const newlyCreated = [];
    for (const recipientId of targetUserIds) {
      if (alreadyIssued.has(recipientId)) continue;

      const code = `CERT-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
      const cert = await tx.eventCertificate.create({
        data: {
          eventId,
          userId: recipientId,
          certificateCode: code,
          issuedById: authContext.userId,
        },
      });

      await tx.studentAchievement.create({
        data: {
          userId: recipientId,
          title: `Participated in ${event.title}`,
          description: `Verified attendance certificate (${code})`,
          category: event.category,
          sourceType: 'Event',
          sourceId: eventId,
          issuerId: authContext.userId,
          verificationStatus: 'VERIFIED',
          isPublic: true,
        },
      });

      await tx.notification.create({
        data: {
          recipientId,
          type: 'CERTIFICATE_ISSUED',
          title: `Certificate issued: ${event.title}`,
          body: `Your verified participation certificate (${code}) is now in your CampusOS portfolio.`,
          sourceType: 'Event',
          sourceId: eventId,
        },
      });

      newlyCreated.push(cert);
    }

    await recordAuditLog(
      {
        actorId: authContext.userId,
        action: 'EVENT_CERTIFICATES_ISSUED',
        targetType: 'Event',
        targetId: eventId,
        metadata: { issuedCount: newlyCreated.length },
      },
      tx
    );

    return {
      issuedCount: newlyCreated.length,
      certificates: newlyCreated,
    };
  });
}

export async function getMyRegistrations(userId) {
  const [registrations, certificates] = await Promise.all([
    prisma.eventRegistration.findMany({
      where: { userId, status: { in: ['REGISTERED', 'WAITLISTED'] } },
      include: {
        event: { include: EVENT_INCLUDE },
        attendance: true,
      },
      orderBy: { event: { startAt: 'asc' } },
    }),
    prisma.eventCertificate.findMany({
      where: { userId },
      select: { eventId: true, certificateCode: true, issuedAt: true },
    }),
  ]);

  const certMap = new Map(certificates.map((c) => [c.eventId, c]));

  return registrations.map((r) => ({
    id: r.id,
    status: r.status,
    registeredAt: r.registeredAt,
    checkInToken: r.status === 'REGISTERED' && !r.tokenRevoked ? r.checkInToken : null,
    tokenExpiresAt: r.tokenExpiresAt,
    checkedInAt: r.attendance?.checkedInAt || null,
    certificate: certMap.get(r.eventId) || null,
    event: r.event,
  }));
}
