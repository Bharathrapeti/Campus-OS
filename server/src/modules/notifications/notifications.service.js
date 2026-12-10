import { prisma } from '../../config/prisma.js';
import { AppError } from '../../errors/AppError.js';
import { emitNotificationToUser } from '../../realtime/socket.js';

const PREF_FLAG_BY_TYPE = {
  ANNOUNCEMENT_PUBLISHED: 'announcementAlerts',
  EVENT_REGISTRATION: 'eventReminders',
  EVENT_WAITLIST_PROMOTED: 'eventReminders',
  COMPLAINT_ASSIGNED: 'complaintUpdates',
  COMPLAINT_STATUS_UPDATED: 'complaintUpdates',
  COMPLAINT_COMMENT: 'complaintUpdates',
  OPPORTUNITY_PUBLISHED: 'opportunityAlerts',
};

export async function createAndEmitNotification(
  { recipientId, type, title, body, sourceType = null, sourceId = null },
  db = prisma
) {
  const pref = await db.notificationPreference.findUnique({
    where: { userId: recipientId },
  });

  if (pref && !pref.inAppEnabled) {
    return null;
  }

  const categoryFlag = PREF_FLAG_BY_TYPE[type];
  if (pref && categoryFlag && pref[categoryFlag] === false) {
    return null;
  }

  const notification = await db.notification.create({
    data: {
      recipientId,
      type,
      title,
      body,
      sourceType,
      sourceId,
    },
  });

  emitNotificationToUser(recipientId, notification);
  return notification;
}

export async function listNotifications(userId, { unreadOnly, page, limit }) {
  const where = {
    recipientId: userId,
    ...(unreadOnly ? { isRead: false } : {}),
  };

  const skip = (page - 1) * limit;
  const [total, unreadCount, items] = await Promise.all([
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { recipientId: userId, isRead: false } }),
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
  ]);

  return {
    items,
    meta: { page, limit, total, unreadCount },
  };
}

export async function markNotificationRead(userId, notificationId) {
  const existing = await prisma.notification.findUnique({
    where: { id: notificationId },
  });

  if (!existing || existing.recipientId !== userId) {
    throw new AppError('Notification not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  if (existing.isRead) {
    return existing;
  }

  return prisma.notification.update({
    where: { id: notificationId },
    data: { isRead: true, readAt: new Date() },
  });
}

export async function markAllNotificationsRead(userId) {
  const result = await prisma.notification.updateMany({
    where: { recipientId: userId, isRead: false },
    data: { isRead: true, readAt: new Date() },
  });

  return { updatedCount: result.count };
}

export async function getPreferences(userId) {
  const existing = await prisma.notificationPreference.findUnique({
    where: { userId },
  });

  if (existing) return existing;

  return prisma.notificationPreference.create({
    data: { userId },
  });
}

export async function updatePreferences(userId, input) {
  return prisma.notificationPreference.upsert({
    where: { userId },
    update: input,
    create: { userId, ...input },
  });
}
