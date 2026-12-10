import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../errors/AppError.js';
import { recordAuditLog } from '../../utils/audit.js';
import { getUploadBaseDir, saveUploadedAttachment } from '../../utils/storage.js';

const ALLOWED_TRANSITIONS = {
  SUBMITTED: new Set(['UNDER_REVIEW', 'ASSIGNED', 'REJECTED']),
  UNDER_REVIEW: new Set(['ASSIGNED', 'IN_PROGRESS', 'WAITING_FOR_STUDENT', 'RESOLVED', 'REJECTED']),
  ASSIGNED: new Set(['IN_PROGRESS', 'WAITING_FOR_STUDENT', 'RESOLVED', 'REJECTED']),
  IN_PROGRESS: new Set(['WAITING_FOR_STUDENT', 'RESOLVED', 'REJECTED', 'ASSIGNED']),
  WAITING_FOR_STUDENT: new Set(['IN_PROGRESS', 'RESOLVED', 'CLOSED']),
  RESOLVED: new Set(['CLOSED', 'REOPENED']),
  REJECTED: new Set(['REOPENED', 'CLOSED']),
  REOPENED: new Set(['UNDER_REVIEW', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'REJECTED']),
  CLOSED: new Set(['REOPENED']),
};

const COMPLAINT_INCLUDE = {
  reporter: { select: { id: true, name: true, email: true } },
  department: { select: { id: true, name: true, code: true } },
  evidenceFile: {
    select: {
      id: true,
      storageKey: true,
      originalName: true,
      mimeType: true,
      sizeBytes: true,
    },
  },
  assignments: {
    where: { isActive: true },
    include: {
      assignee: { select: { id: true, name: true, email: true } },
    },
  },
  comments: {
    include: {
      author: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: 'asc' },
  },
  statusHistory: {
    include: {
      changedBy: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: 'asc' },
  },
};

function getDeptAdminIds(authContext) {
  return authContext.roleAssignments
    .filter((ra) => ra.roleName === 'DEPARTMENT_ADMIN' && ra.departmentId)
    .map((ra) => ra.departmentId);
}

function generateTicketNumber() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `CMP-${datePart}-${randPart}`;
}

function getAccessFlags(authContext, complaint) {
  const isReporter = complaint.reporterId === authContext.userId;
  const isSuperAdmin = authContext.isSuperAdmin;
  const deptAdminIds = getDeptAdminIds(authContext);
  const isScopedDeptAdmin = Boolean(
    complaint.departmentId && deptAdminIds.includes(complaint.departmentId)
  );
  const isAssignedHandler = (complaint.assignments || []).some(
    (a) => a.isActive && a.assigneeId === authContext.userId
  );

  return {
    isReporter,
    isSuperAdmin,
    isScopedDeptAdmin,
    isAssignedHandler,
    canView: isReporter || isSuperAdmin || isScopedDeptAdmin || isAssignedHandler,
    canHandleStaffActions: isSuperAdmin || isScopedDeptAdmin || isAssignedHandler,
    canRouteOrAssign: isSuperAdmin || isScopedDeptAdmin,
  };
}

function sanitizeComplaint(complaint, authContext) {
  const flags = getAccessFlags(authContext, complaint);
  const hideReporterIdentity =
    complaint.privacyLevel === 'ANONYMOUS_TO_DEPARTMENT' &&
    !flags.isReporter &&
    !flags.isSuperAdmin;

  const safeEvidence = complaint.evidenceFile
    ? {
        id: complaint.evidenceFile.id,
        originalName: complaint.evidenceFile.originalName,
        mimeType: complaint.evidenceFile.mimeType,
        sizeBytes: complaint.evidenceFile.sizeBytes,
        url: `/api/v1/complaints/${complaint.id}/evidence`,
      }
    : null;

  const visibleComments = (complaint.comments || [])
    .filter((c) => (flags.canHandleStaffActions ? true : !c.isInternal))
    .map((c) => ({
      id: c.id,
      body: c.body,
      isInternal: c.isInternal,
      createdAt: c.createdAt,
      author:
        hideReporterIdentity && c.authorId === complaint.reporterId
          ? { id: null, name: 'Anonymous Reporter' }
          : c.author,
    }));

  const visibleHistory = (complaint.statusHistory || []).map((h) => ({
    id: h.id,
    fromStatus: h.fromStatus,
    toStatus: h.toStatus,
    note: h.note,
    createdAt: h.createdAt,
    changedBy:
      hideReporterIdentity && h.changedById === complaint.reporterId
        ? { id: null, name: 'Anonymous Reporter' }
        : h.changedBy,
  }));

  return {
    id: complaint.id,
    ticketNumber: complaint.ticketNumber,
    category: complaint.category,
    location: complaint.location,
    description: complaint.description,
    privacyLevel: complaint.privacyLevel,
    status: complaint.status,
    resolutionSummary: complaint.resolutionSummary,
    department: complaint.department,
    evidenceFile: safeEvidence,
    reporter: hideReporterIdentity
      ? { id: null, name: 'Anonymous Reporter', email: null }
      : complaint.reporter,
    assignments: complaint.assignments,
    comments: visibleComments,
    statusHistory: visibleHistory,
    createdAt: complaint.createdAt,
    updatedAt: complaint.updatedAt,
    permissions: {
      isReporter: flags.isReporter,
      canHandleStaffActions: flags.canHandleStaffActions,
      canRouteOrAssign: flags.canRouteOrAssign,
    },
  };
}

export async function createComplaint(authContext, input, meta = {}) {
  if (input.departmentId) {
    const dept = await prisma.department.findUnique({ where: { id: input.departmentId } });
    if (!dept || !dept.isActive) {
      throw new AppError('Selected department was not found or is inactive', {
        statusCode: 400,
        code: 'INVALID_DEPARTMENT',
      });
    }
  }

  const created = await prisma.$transaction(async (tx) => {
    const complaint = await tx.complaint.create({
      data: {
        ticketNumber: generateTicketNumber(),
        reporterId: authContext.userId,
        departmentId: input.departmentId || null,
        category: input.category,
        location: input.location || null,
        description: input.description,
        privacyLevel: input.privacyLevel,
        status: 'SUBMITTED',
        statusHistory: {
          create: {
            fromStatus: null,
            toStatus: 'SUBMITTED',
            changedById: authContext.userId,
            note: 'Complaint submitted',
          },
        },
      },
      include: COMPLAINT_INCLUDE,
    });

    await recordAuditLog(
      {
        actorId: authContext.userId,
        action: 'COMPLAINT_SUBMITTED',
        targetType: 'Complaint',
        targetId: complaint.id,
        metadata: {
          ticketNumber: complaint.ticketNumber,
          privacyLevel: complaint.privacyLevel,
          departmentId: complaint.departmentId,
        },
        ipAddress: meta.ipAddress || null,
      },
      tx
    );

    return complaint;
  });

  return sanitizeComplaint(created, authContext);
}

export async function uploadComplaintEvidence(authContext, complaintId, file) {
  const existing = await prisma.complaint.findUnique({ where: { id: complaintId } });
  if (!existing) {
    throw new AppError('Complaint not found', { statusCode: 404, code: 'NOT_FOUND' });
  }
  if (existing.reporterId !== authContext.userId && !authContext.isSuperAdmin) {
    throw new AppError('Only the reporter can upload evidence to this complaint', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }

  const updated = await prisma.$transaction(async (tx) => {
    const fileRecord = await saveUploadedAttachment(
      {
        buffer: file.buffer,
        originalName: file.originalname,
        declaredMime: file.mimetype,
        uploaderId: authContext.userId,
        folder: 'evidence',
      },
      tx
    );

    return tx.complaint.update({
      where: { id: complaintId },
      data: { evidenceFileId: fileRecord.id },
      include: COMPLAINT_INCLUDE,
    });
  });

  return sanitizeComplaint(updated, authContext);
}

export async function getComplaintEvidenceFile(authContext, complaintId) {
  const complaint = await prisma.complaint.findUnique({
    where: { id: complaintId },
    include: {
      evidenceFile: true,
      assignments: { where: { isActive: true } },
    },
  });

  if (!complaint || !complaint.evidenceFile) {
    throw new AppError('Evidence file not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  const flags = getAccessFlags(authContext, complaint);
  if (!flags.canView) {
    throw new AppError('Evidence file not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  const safeKey = complaint.evidenceFile.storageKey;
  if (safeKey.includes('..')) {
    throw new AppError('Invalid file key', { statusCode: 400, code: 'INVALID_FILE' });
  }

  const fullPath = path.join(getUploadBaseDir(), safeKey);
  const buffer = await fs.readFile(fullPath).catch(() => null);
  if (!buffer) {
    throw new AppError('Evidence file missing from storage', {
      statusCode: 404,
      code: 'NOT_FOUND',
    });
  }

  return {
    buffer,
    mimeType: complaint.evidenceFile.mimeType,
    originalName: complaint.evidenceFile.originalName,
  };
}

export async function listComplaints(
  authContext,
  { scope, status, departmentId, search, page, limit }
) {
  const deptAdminIds = getDeptAdminIds(authContext);
  const isSuperAdmin = authContext.isSuperAdmin;
  const isDeptAdmin = deptAdminIds.length > 0;
  const isHandler = authContext.hasPermission('COMPLAINT_HANDLE_ASSIGNED');

  const effectiveScope =
    scope || (isSuperAdmin ? 'all' : isDeptAdmin ? 'department' : isHandler ? 'assigned' : 'mine');

  if (effectiveScope === 'all' && !isSuperAdmin) {
    throw new AppError('Only Super Administrators can list all campus complaints', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }

  if (effectiveScope === 'department') {
    if (!isSuperAdmin && !isDeptAdmin) {
      throw new AppError('Department administrator scope required', {
        statusCode: 403,
        code: 'FORBIDDEN',
      });
    }
    if (!isSuperAdmin && departmentId && !deptAdminIds.includes(departmentId)) {
      throw new AppError('You cannot read complaints outside your assigned department', {
        statusCode: 403,
        code: 'FORBIDDEN',
      });
    }
  }

  const where = {
    ...(status ? { status } : {}),
    ...(search
      ? {
          OR: [
            { ticketNumber: { contains: search, mode: 'insensitive' } },
            { category: { contains: search, mode: 'insensitive' } },
            { description: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  if (effectiveScope === 'mine') {
    where.reporterId = authContext.userId;
  } else if (effectiveScope === 'assigned') {
    where.assignments = { some: { assigneeId: authContext.userId, isActive: true } };
  } else if (effectiveScope === 'department') {
    where.departmentId = isSuperAdmin
      ? departmentId || undefined
      : departmentId || { in: deptAdminIds };
  } else if (effectiveScope === 'all' && departmentId) {
    where.departmentId = departmentId;
  }

  const skip = (page - 1) * limit;
  const [total, rows] = await Promise.all([
    prisma.complaint.count({ where }),
    prisma.complaint.findMany({
      where,
      include: COMPLAINT_INCLUDE,
      orderBy: { updatedAt: 'desc' },
      skip,
      take: limit,
    }),
  ]);

  return {
    items: rows.map((row) => sanitizeComplaint(row, authContext)),
    meta: { page, limit, total },
  };
}

export async function getComplaintById(authContext, complaintId) {
  const complaint = await prisma.complaint.findUnique({
    where: { id: complaintId },
    include: COMPLAINT_INCLUDE,
  });

  if (!complaint) {
    throw new AppError('Complaint not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  const flags = getAccessFlags(authContext, complaint);
  if (!flags.canView) {
    throw new AppError('Complaint not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  return sanitizeComplaint(complaint, authContext);
}

export async function assignComplaint(
  authContext,
  complaintId,
  { assigneeId, departmentId },
  meta = {}
) {
  const existing = await prisma.complaint.findUnique({
    where: { id: complaintId },
    include: { assignments: { where: { isActive: true } } },
  });

  if (!existing) {
    throw new AppError('Complaint not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  const flags = getAccessFlags(authContext, existing);
  if (!flags.canRouteOrAssign) {
    throw new AppError('You do not have authority to assign or route this complaint', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }

  if (departmentId && !authContext.isSuperAdmin) {
    const deptAdminIds = getDeptAdminIds(authContext);
    if (!deptAdminIds.includes(departmentId)) {
      throw new AppError('You cannot route complaints to another department', {
        statusCode: 403,
        code: 'FORBIDDEN',
      });
    }
  }

  const assignee = await prisma.user.findUnique({ where: { id: assigneeId } });
  if (!assignee || assignee.accountStatus !== 'ACTIVE') {
    throw new AppError('Assignee must be an ACTIVE user account', {
      statusCode: 400,
      code: 'INVALID_ASSIGNEE',
    });
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.complaintAssignment.updateMany({
      where: { complaintId, isActive: true },
      data: { isActive: false },
    });

    await tx.complaintAssignment.create({
      data: {
        complaintId,
        assigneeId,
        assignedById: authContext.userId,
        isActive: true,
      },
    });

    const nextStatus =
      existing.status === 'SUBMITTED' ||
      existing.status === 'UNDER_REVIEW' ||
      existing.status === 'REOPENED'
        ? 'ASSIGNED'
        : existing.status;

    if (nextStatus !== existing.status) {
      await tx.complaintStatusHistory.create({
        data: {
          complaintId,
          fromStatus: existing.status,
          toStatus: nextStatus,
          changedById: authContext.userId,
          note: `Assigned to ${assignee.name}`,
        },
      });
    }

    const saved = await tx.complaint.update({
      where: { id: complaintId },
      data: {
        status: nextStatus,
        ...(departmentId ? { departmentId } : {}),
      },
      include: COMPLAINT_INCLUDE,
    });

    await tx.notification.create({
      data: {
        recipientId: assigneeId,
        type: 'COMPLAINT_ASSIGNED',
        title: `Complaint assigned: ${existing.ticketNumber}`,
        body: 'A complaint has been assigned to you for review in CampusOS.',
        sourceType: 'Complaint',
        sourceId: complaintId,
      },
    });

    await tx.notification.create({
      data: {
        recipientId: existing.reporterId,
        type: 'COMPLAINT_STATUS_UPDATED',
        title: `Update on ${existing.ticketNumber}`,
        body: `Your complaint status is now ${nextStatus}.`,
        sourceType: 'Complaint',
        sourceId: complaintId,
      },
    });

    await recordAuditLog(
      {
        actorId: authContext.userId,
        action: 'COMPLAINT_ASSIGNED',
        targetType: 'Complaint',
        targetId: complaintId,
        metadata: { assigneeId, departmentId: departmentId || existing.departmentId },
        ipAddress: meta.ipAddress || null,
      },
      tx
    );

    return saved;
  });

  return sanitizeComplaint(updated, authContext);
}

export async function addComment(authContext, complaintId, { body, isInternal = false }) {
  const existing = await prisma.complaint.findUnique({
    where: { id: complaintId },
    include: { assignments: { where: { isActive: true } } },
  });

  if (!existing) {
    throw new AppError('Complaint not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  const flags = getAccessFlags(authContext, existing);
  if (!flags.canView) {
    throw new AppError('Complaint not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  if (isInternal && !flags.canHandleStaffActions) {
    throw new AppError('Only authorized staff or administrators can post internal notes', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.complaintComment.create({
      data: {
        complaintId,
        authorId: authContext.userId,
        body,
        isInternal,
      },
    });

    // Notify reporter only on public staff comments (do not leak private text in notification preview)
    if (!isInternal && authContext.userId !== existing.reporterId) {
      await tx.notification.create({
        data: {
          recipientId: existing.reporterId,
          type: 'COMPLAINT_COMMENT',
          title: `New response on ${existing.ticketNumber}`,
          body: 'An authorized staff member posted an update. Sign in to view details.',
          sourceType: 'Complaint',
          sourceId: complaintId,
        },
      });
    }

    return tx.complaint.findUnique({
      where: { id: complaintId },
      include: COMPLAINT_INCLUDE,
    });
  });

  return sanitizeComplaint(updated, authContext);
}

export async function updateComplaintStatus(
  authContext,
  complaintId,
  { status, note = null, resolutionSummary = null },
  meta = {}
) {
  const existing = await prisma.complaint.findUnique({
    where: { id: complaintId },
    include: { assignments: { where: { isActive: true } } },
  });

  if (!existing) {
    throw new AppError('Complaint not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  const flags = getAccessFlags(authContext, existing);
  if (!flags.canView) {
    throw new AppError('Complaint not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  if (!flags.canHandleStaffActions) {
    // Reporters can only reopen or close an already RESOLVED/REJECTED complaint
    const reporterAllowed =
      flags.isReporter &&
      ((existing.status === 'RESOLVED' && (status === 'REOPENED' || status === 'CLOSED')) ||
        (existing.status === 'WAITING_FOR_STUDENT' && status === 'CLOSED'));
    if (!reporterAllowed) {
      throw new AppError('You are not authorized to perform this complaint status transition', {
        statusCode: 403,
        code: 'FORBIDDEN',
      });
    }
  }

  if (status === 'REOPENED' && existing.status === 'CLOSED' && !authContext.isSuperAdmin) {
    throw new AppError('Only Super Administrators can reopen a closed complaint', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }

  const allowedNext = ALLOWED_TRANSITIONS[existing.status] || new Set();
  if (!allowedNext.has(status)) {
    throw new AppError(`Cannot transition complaint from ${existing.status} to ${status}`, {
      statusCode: 400,
      code: 'INVALID_STATUS_TRANSITION',
    });
  }

  const updated = await prisma.$transaction(async (tx) => {
    const saved = await tx.complaint.update({
      where: { id: complaintId },
      data: {
        status,
        ...(resolutionSummary ? { resolutionSummary } : {}),
      },
      include: COMPLAINT_INCLUDE,
    });

    await tx.complaintStatusHistory.create({
      data: {
        complaintId,
        fromStatus: existing.status,
        toStatus: status,
        changedById: authContext.userId,
        note: note || (status === 'RESOLVED' ? resolutionSummary : null),
      },
    });

    if (authContext.userId !== existing.reporterId) {
      await tx.notification.create({
        data: {
          recipientId: existing.reporterId,
          type: 'COMPLAINT_STATUS_UPDATED',
          title: `Complaint ${existing.ticketNumber} updated`,
          body: `Status changed to ${status}.`,
          sourceType: 'Complaint',
          sourceId: complaintId,
        },
      });
    }

    await recordAuditLog(
      {
        actorId: authContext.userId,
        action: 'COMPLAINT_STATUS_UPDATED',
        targetType: 'Complaint',
        targetId: complaintId,
        metadata: { fromStatus: existing.status, toStatus: status },
        ipAddress: meta.ipAddress || null,
      },
      tx
    );

    return saved;
  });

  return sanitizeComplaint(updated, authContext);
}
