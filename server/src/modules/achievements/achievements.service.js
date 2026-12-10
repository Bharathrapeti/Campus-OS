import { prisma } from '../../config/prisma.js';
import { AppError } from '../../errors/AppError.js';
import { recordAuditLog } from '../../utils/audit.js';

export async function getMyPortfolio(userId) {
  const [achievements, certificates, activities] = await Promise.all([
    prisma.studentAchievement.findMany({
      where: { userId },
      include: {
        issuer: { select: { id: true, name: true, email: true } },
      },
      orderBy: { issuedAt: 'desc' },
    }),
    prisma.eventCertificate.findMany({
      where: { userId },
      include: {
        event: { select: { id: true, title: true, category: true, startAt: true, venue: true } },
        issuedBy: { select: { id: true, name: true } },
      },
      orderBy: { issuedAt: 'desc' },
    }),
    prisma.activityRecord.findMany({
      where: { userId },
      orderBy: { occurredAt: 'desc' },
      take: 30,
    }),
  ]);

  return {
    achievements,
    certificates,
    activities,
  };
}

export async function getPublicPortfolio(authContext, targetUserId) {
  const targetUser = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: {
      id: true,
      name: true,
      avatarUrl: true,
      accountStatus: true,
      studentProfile: {
        select: {
          programme: true,
          academicYear: true,
          skills: true,
          interests: true,
          department: { select: { id: true, name: true, code: true } },
        },
      },
    },
  });

  if (!targetUser || targetUser.accountStatus !== 'ACTIVE') {
    throw new AppError('Student portfolio not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  const isOwnerOrAdmin = authContext.userId === targetUserId || authContext.isSuperAdmin;

  const achievements = await prisma.studentAchievement.findMany({
    where: {
      userId: targetUserId,
      verificationStatus: 'VERIFIED',
      ...(isOwnerOrAdmin ? {} : { isPublic: true }),
    },
    include: {
      issuer: { select: { id: true, name: true } },
    },
    orderBy: { issuedAt: 'desc' },
  });

  return {
    student: {
      id: targetUser.id,
      name: targetUser.name,
      avatarUrl: targetUser.avatarUrl,
      studentProfile: targetUser.studentProfile,
    },
    achievements,
  };
}

export async function toggleAchievementVisibility(userId, achievementId, { isPublic }) {
  const existing = await prisma.studentAchievement.findUnique({
    where: { id: achievementId },
  });

  if (!existing || existing.userId !== userId) {
    throw new AppError('Achievement not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  return prisma.studentAchievement.update({
    where: { id: achievementId },
    data: { isPublic },
    include: {
      issuer: { select: { id: true, name: true, email: true } },
    },
  });
}

export async function issueVerifiedAchievement(authContext, input, meta = {}) {
  const recipient = await prisma.user.findUnique({ where: { id: input.userId } });
  if (!recipient || recipient.accountStatus !== 'ACTIVE') {
    throw new AppError('Recipient must be an ACTIVE user account', {
      statusCode: 400,
      code: 'INVALID_RECIPIENT',
    });
  }

  return prisma.$transaction(async (tx) => {
    const achievement = await tx.studentAchievement.create({
      data: {
        userId: input.userId,
        title: input.title,
        description: input.description || null,
        category: input.category,
        sourceType: input.sourceType,
        sourceId: input.sourceId,
        issuerId: authContext.userId,
        verificationStatus: 'VERIFIED',
        isPublic: true,
      },
      include: {
        issuer: { select: { id: true, name: true, email: true } },
      },
    });

    await tx.notification.create({
      data: {
        recipientId: input.userId,
        type: 'ACHIEVEMENT_ISSUED',
        title: `New verified achievement: ${input.title}`,
        body: `Added to your CampusOS digital portfolio by ${authContext.name}.`,
        sourceType: 'StudentAchievement',
        sourceId: achievement.id,
      },
    });

    await recordAuditLog(
      {
        actorId: authContext.userId,
        action: 'ACHIEVEMENT_ISSUED',
        targetType: 'StudentAchievement',
        targetId: achievement.id,
        metadata: { recipientId: input.userId, category: input.category },
        ipAddress: meta.ipAddress || null,
      },
      tx
    );

    return achievement;
  });
}
