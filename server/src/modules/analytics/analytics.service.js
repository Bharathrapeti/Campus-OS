import { env } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../errors/AppError.js';

function getDeptAdminIds(authContext) {
  return authContext.roleAssignments
    .filter((ra) => ra.roleName === 'DEPARTMENT_ADMIN' && ra.departmentId)
    .map((ra) => ra.departmentId);
}

function resolveAuthorizedDepartmentIds(authContext, requestedDepartmentId) {
  if (authContext.isSuperAdmin) {
    return requestedDepartmentId ? [requestedDepartmentId] : null;
  }

  if (!authContext.hasPermission('ANALYTICS_VIEW_DEPT')) {
    throw new AppError('You do not have permission to view administrative analytics', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }

  const adminDeptIds = getDeptAdminIds(authContext);
  if (adminDeptIds.length === 0) {
    throw new AppError('No department scope assigned to your administrator role', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }

  if (requestedDepartmentId && !adminDeptIds.includes(requestedDepartmentId)) {
    throw new AppError('You cannot access analytics outside your assigned department', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }

  return requestedDepartmentId ? [requestedDepartmentId] : adminDeptIds;
}

function buildDateFilter(from, to, field = 'createdAt') {
  if (!from && !to) return {};
  return {
    [field]: {
      ...(from ? { gte: from } : {}),
      ...(to ? { lte: to } : {}),
    },
  };
}

export function toCsv(headers, rows) {
  function escapeCell(value) {
    let str = value === null || value === undefined ? '' : String(value);
    if (/^[=+\-@\t\r]/.test(str)) {
      str = `'${str}`;
    }
    if (/[",\n\r]/.test(str)) {
      str = `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  const headerLine = headers.map((h) => escapeCell(h.label)).join(',');
  const bodyLines = rows.map((row) => headers.map((h) => escapeCell(row[h.key])).join(','));
  return [headerLine, ...bodyLines].join('\r\n');
}

export async function getAnalyticsOverview(authContext, { departmentId, from, to }) {
  const deptIds = resolveAuthorizedDepartmentIds(authContext, departmentId);

  const userScopeWhere = deptIds
    ? {
        OR: [
          { studentProfile: { departmentId: { in: deptIds } } },
          { facultyProfile: { departmentId: { in: deptIds } } },
        ],
      }
    : {};

  const eventScopeWhere = {
    ...(deptIds ? { departmentId: { in: deptIds } } : {}),
    ...buildDateFilter(from, to, 'startAt'),
  };

  const complaintScopeWhere = {
    ...(deptIds ? { departmentId: { in: deptIds } } : {}),
    ...buildDateFilter(from, to, 'createdAt'),
  };

  const clubScopeWhere = deptIds ? { departmentId: { in: deptIds } } : {};

  const [
    activeUsersCount,
    pendingVerificationCount,
    eventsCount,
    totalRegistrations,
    totalAttendances,
    activeClubsCount,
    activeClubMembershipsCount,
    complaints,
    departments,
  ] = await Promise.all([
    prisma.user.count({ where: { accountStatus: 'ACTIVE', ...userScopeWhere } }),
    prisma.user.count({ where: { accountStatus: 'PENDING_VERIFICATION', ...userScopeWhere } }),
    prisma.event.count({
      where: { status: { in: ['PUBLISHED', 'COMPLETED'] }, ...eventScopeWhere },
    }),
    prisma.eventRegistration.count({
      where: {
        status: 'REGISTERED',
        event: eventScopeWhere,
      },
    }),
    prisma.eventAttendance.count({
      where: {
        event: eventScopeWhere,
      },
    }),
    prisma.club.count({ where: { status: 'ACTIVE', ...clubScopeWhere } }),
    prisma.clubMembership.count({
      where: {
        status: 'ACTIVE',
        club: clubScopeWhere,
      },
    }),
    prisma.complaint.findMany({
      where: complaintScopeWhere,
      select: {
        id: true,
        status: true,
        createdAt: true,
        statusHistory: {
          where: { toStatus: 'RESOLVED' },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { createdAt: true },
        },
      },
    }),
    prisma.department.findMany({
      where: {
        isActive: true,
        ...(deptIds ? { id: { in: deptIds } } : {}),
      },
      orderBy: { code: 'asc' },
      select: {
        id: true,
        code: true,
        name: true,
        _count: {
          select: {
            students: true,
            events: true,
            complaints: true,
          },
        },
      },
    }),
  ]);

  const complaintsTotal = complaints.length;
  const complaintsResolved = complaints.filter(
    (c) => c.status === 'RESOLVED' || c.status === 'CLOSED'
  ).length;
  const complaintsOpen = complaintsTotal - complaintsResolved;

  const resolutionDurationsHours = complaints
    .filter((c) => c.statusHistory.length > 0)
    .map(
      (c) => (c.statusHistory[0].createdAt.getTime() - c.createdAt.getTime()) / (1000 * 60 * 60)
    );
  const avgComplaintResolutionHours =
    resolutionDurationsHours.length > 0
      ? Number(
          (
            resolutionDurationsHours.reduce((sum, h) => sum + h, 0) /
            resolutionDurationsHours.length
          ).toFixed(1)
        )
      : 0;

  const attendanceRatePercent =
    totalRegistrations > 0 ? Number(((totalAttendances / totalRegistrations) * 100).toFixed(1)) : 0;

  return {
    scope: deptIds ? { departmentIds: deptIds } : { campusWide: true },
    metrics: {
      activeUsersCount,
      pendingVerificationCount,
      eventsCount,
      totalRegistrations,
      totalAttendances,
      attendanceRatePercent,
      activeClubsCount,
      activeClubMembershipsCount,
      complaintsTotal,
      complaintsResolved,
      complaintsOpen,
      avgComplaintResolutionHours,
    },
    departmentalParticipation: departments.map((d) => ({
      departmentId: d.id,
      code: d.code,
      name: d.name,
      studentsCount: d._count.students,
      eventsCount: d._count.events,
      complaintsCount: d._count.complaints,
    })),
  };
}

export async function getEventsReport(authContext, { departmentId, from, to }) {
  const deptIds = resolveAuthorizedDepartmentIds(authContext, departmentId);

  const events = await prisma.event.findMany({
    where: {
      ...(deptIds ? { departmentId: { in: deptIds } } : {}),
      ...buildDateFilter(from, to, 'startAt'),
    },
    include: {
      department: { select: { code: true, name: true } },
      _count: {
        select: {
          registrations: { where: { status: 'REGISTERED' } },
          attendances: true,
          certificates: true,
        },
      },
    },
    orderBy: { startAt: 'desc' },
  });

  return events.map((ev) => {
    const registeredCount = ev._count.registrations;
    const attendedCount = ev._count.attendances;
    const attendanceRatePercent =
      registeredCount > 0 ? Number(((attendedCount / registeredCount) * 100).toFixed(1)) : 0;

    return {
      id: ev.id,
      title: ev.title,
      category: ev.category,
      status: ev.status,
      departmentCode: ev.department?.code || 'CAMPUS',
      startAt: ev.startAt.toISOString(),
      capacity: ev.capacity,
      registeredCount,
      attendedCount,
      attendanceRatePercent,
      certificatesIssued: ev._count.certificates,
    };
  });
}

export async function getComplaintsReport(authContext, { departmentId, from, to }) {
  const deptIds = resolveAuthorizedDepartmentIds(authContext, departmentId);

  const complaints = await prisma.complaint.findMany({
    where: {
      ...(deptIds ? { departmentId: { in: deptIds } } : {}),
      ...buildDateFilter(from, to, 'createdAt'),
    },
    include: {
      department: { select: { code: true } },
      statusHistory: {
        where: { toStatus: 'RESOLVED' },
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: { createdAt: true },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  return complaints.map((c) => ({
    id: c.id,
    ticketNumber: c.ticketNumber,
    category: c.category,
    departmentCode: c.department?.code || 'CAMPUS',
    privacyLevel: c.privacyLevel,
    status: c.status,
    createdAt: c.createdAt.toISOString(),
    resolvedAt: c.statusHistory[0]?.createdAt?.toISOString() || '',
  }));
}

export async function listAuditLogs(authContext, { action, targetType, page, limit }) {
  if (!authContext.hasPermission('ANALYTICS_VIEW_CAMPUS') || !authContext.isSuperAdmin) {
    throw new AppError('Only Super Administrators can inspect platform audit logs', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }

  const where = {
    ...(action ? { action: { contains: action, mode: 'insensitive' } } : {}),
    ...(targetType ? { targetType: { equals: targetType, mode: 'insensitive' } } : {}),
  };

  const skip = (page - 1) * limit;
  const [total, items] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      include: {
        actor: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
  ]);

  return {
    items,
    meta: { page, limit, total },
  };
}

export function getPlatformSettingsSummary(authContext) {
  if (!authContext.isSuperAdmin) {
    throw new AppError('Only Super Administrators can view platform settings', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }

  return {
    environment: env.NODE_ENV,
    storageDriver: env.STORAGE_DRIVER,
    googleOAuthConfigured: Boolean(env.GOOGLE_CLIENT_ID),
    accessTokenTtl: env.ACCESS_TOKEN_TTL,
    refreshTokenTtlDays: env.REFRESH_TOKEN_TTL_DAYS,
    verificationPolicy: 'ADMIN_OR_ROSTER_APPROVAL',
  };
}
