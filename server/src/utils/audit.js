import { prisma } from '../config/prisma.js';

/**
 * Append a structured, non-secret audit record for sensitive administrative or security actions.
 */
export async function recordAuditLog(
  { actorId = null, action, targetType, targetId = null, metadata = null, ipAddress = null },
  db = prisma
) {
  return db.auditLog.create({
    data: {
      actorId,
      action,
      targetType,
      targetId,
      metadata,
      ipAddress,
    },
  });
}
