import { prisma } from '../../config/prisma.js';
import { AppError } from '../../errors/AppError.js';
import { recordAuditLog } from '../../utils/audit.js';
import { saveUploadedImage } from '../../utils/storage.js';

const MATCH_DISCLAIMER =
  'Possible match suggested by rule-based comparison. Always verify identifying details before handover.';

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'near',
  'from',
  'that',
  'this',
  'lost',
  'found',
  'item',
  'inside',
]);

const ITEM_PUBLIC_INCLUDE = {
  imageFile: { select: { id: true, url: true, originalName: true } },
  reporter: { select: { id: true, name: true } }, // Never expose reporter email publicly
};

function tokenize(text) {
  return new Set(
    String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !STOP_WORDS.has(w))
  );
}

export function computeMatchScore(source, candidate) {
  let score = 0;
  const reasons = [];

  if (source.category.toLowerCase() === candidate.category.toLowerCase()) {
    score += 0.35;
    reasons.push(`Same category (${candidate.category})`);
  }

  const srcTokens = tokenize(`${source.title} ${source.description}`);
  const candTokens = tokenize(`${candidate.title} ${candidate.description}`);
  const sharedKeywords = [...srcTokens].filter((t) => candTokens.has(t));
  if (sharedKeywords.length > 0) {
    const ratio = Math.min(
      1,
      sharedKeywords.length / Math.max(2, Math.min(srcTokens.size, candTokens.size))
    );
    score += Number((0.35 * ratio).toFixed(2));
    reasons.push(`Keyword overlap: ${sharedKeywords.slice(0, 4).join(', ')}`);
  }

  const srcLoc = tokenize(source.location);
  const candLoc = tokenize(candidate.location);
  const sharedLoc = [...srcLoc].filter((t) => candLoc.has(t));
  if (sharedLoc.length > 0) {
    score += 0.2;
    reasons.push(`Location match: ${sharedLoc.slice(0, 3).join(', ')}`);
  }

  const diffDays =
    Math.abs(new Date(source.incidentDate).getTime() - new Date(candidate.incidentDate).getTime()) /
    (1000 * 60 * 60 * 24);
  if (diffDays <= 7) {
    score += 0.1;
    reasons.push('Reported within 7 days');
  }

  return { score: Number(score.toFixed(2)), reasons };
}

async function generateMatchesForItem(item, db = prisma) {
  const oppositeType = item.type === 'LOST' ? 'FOUND' : 'LOST';
  const candidates = await db.lostFoundItem.findMany({
    where: {
      id: { not: item.id },
      type: oppositeType,
      status: 'OPEN',
    },
    take: 100,
    orderBy: { createdAt: 'desc' },
  });

  for (const candidate of candidates) {
    const { score, reasons } = computeMatchScore(item, candidate);
    if (score >= 0.35) {
      await db.lostFoundMatch.upsert({
        where: {
          sourceItemId_candidateItemId: {
            sourceItemId: item.id,
            candidateItemId: candidate.id,
          },
        },
        update: { score, matchReasons: reasons },
        create: {
          sourceItemId: item.id,
          candidateItemId: candidate.id,
          score,
          matchReasons: reasons,
        },
      });
    }
  }
}

export async function createLostFoundItem(authContext, input) {
  const created = await prisma.lostFoundItem.create({
    data: {
      type: input.type,
      title: input.title,
      category: input.category,
      description: input.description,
      location: input.location,
      incidentDate: input.incidentDate,
      reporterId: authContext.userId,
      status: 'OPEN',
    },
    include: ITEM_PUBLIC_INCLUDE,
  });

  await generateMatchesForItem(created);
  return created;
}

export async function uploadLostFoundImage(authContext, itemId, file) {
  const item = await prisma.lostFoundItem.findUnique({ where: { id: itemId } });
  if (!item) {
    throw new AppError('Item report not found', { statusCode: 404, code: 'NOT_FOUND' });
  }
  if (item.reporterId !== authContext.userId && !authContext.hasPermission('LOST_FOUND_MODERATE')) {
    throw new AppError('Only the reporter or moderator can attach an image', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }

  return prisma.$transaction(async (tx) => {
    const fileRecord = await saveUploadedImage(
      {
        buffer: file.buffer,
        originalName: file.originalname,
        declaredMime: file.mimetype,
        uploaderId: authContext.userId,
        folder: 'lost-found',
      },
      tx
    );

    return tx.lostFoundItem.update({
      where: { id: itemId },
      data: { imageFileId: fileRecord.id },
      include: ITEM_PUBLIC_INCLUDE,
    });
  });
}

export async function listLostFoundItems(
  authContext,
  { scope, type, category, status, search, page, limit }
) {
  const isModerator = authContext.hasPermission('LOST_FOUND_MODERATE');

  if (scope === 'moderation' && !isModerator) {
    throw new AppError('Moderator permission required', { statusCode: 403, code: 'FORBIDDEN' });
  }

  const where = {
    ...(type ? { type } : {}),
    ...(category ? { category: { equals: category, mode: 'insensitive' } } : {}),
    ...(search
      ? {
          OR: [
            { title: { contains: search, mode: 'insensitive' } },
            { description: { contains: search, mode: 'insensitive' } },
            { location: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  if (scope === 'mine') {
    where.OR = [
      { reporterId: authContext.userId },
      { claims: { some: { claimantId: authContext.userId } } },
    ];
    if (status) where.status = status;
  } else if (scope === 'moderation') {
    if (status) where.status = status;
  } else {
    where.status =
      status && status !== 'REMOVED' ? status : { in: ['OPEN', 'CLAIMED', 'RESOLVED'] };
  }

  const skip = (page - 1) * limit;
  const [total, items] = await Promise.all([
    prisma.lostFoundItem.count({ where }),
    prisma.lostFoundItem.findMany({
      where,
      include: ITEM_PUBLIC_INCLUDE,
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
  ]);

  return {
    items: items.map((item) => ({
      ...item,
      isReporter: item.reporterId === authContext.userId,
    })),
    meta: { page, limit, total },
  };
}

export async function getLostFoundItemById(authContext, itemId) {
  const item = await prisma.lostFoundItem.findUnique({
    where: { id: itemId },
    include: ITEM_PUBLIC_INCLUDE,
  });

  if (!item) {
    throw new AppError('Item report not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  const isModerator = authContext.hasPermission('LOST_FOUND_MODERATE');
  const isReporter = item.reporterId === authContext.userId;

  if (item.status === 'REMOVED' && !isModerator && !isReporter) {
    throw new AppError('Item report not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  // Only reporter or moderator sees all claims; claimants see only their own claim; others see none
  const claims = await prisma.lostFoundClaim.findMany({
    where: isReporter || isModerator ? { itemId } : { itemId, claimantId: authContext.userId },
    include: {
      claimant: {
        select: {
          id: true,
          name: true,
          // Expose claimant email ONLY to authorized moderators/reporter after claim review if needed? Keep email hidden from peers!
          ...(isModerator ? { email: true } : {}),
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  return {
    ...item,
    isReporter,
    canModerate: isModerator,
    claims,
  };
}

export async function getSuggestedMatches(authContext, itemId) {
  const item = await prisma.lostFoundItem.findUnique({ where: { id: itemId } });
  if (!item) {
    throw new AppError('Item report not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  await generateMatchesForItem(item);

  const matches = await prisma.lostFoundMatch.findMany({
    where: {
      sourceItemId: itemId,
      dismissed: false,
      candidateItem: { status: 'OPEN' },
    },
    include: {
      candidateItem: { include: ITEM_PUBLIC_INCLUDE },
    },
    orderBy: { score: 'desc' },
    take: 10,
  });

  return {
    disclaimer: MATCH_DISCLAIMER,
    items: matches.map((m) => ({
      id: m.id,
      score: m.score,
      matchReasons: m.matchReasons,
      candidateItem: m.candidateItem,
    })),
  };
}

export async function submitClaim(authContext, itemId, { message }) {
  const item = await prisma.lostFoundItem.findUnique({ where: { id: itemId } });
  if (
    !item ||
    item.status === 'REMOVED' ||
    item.status === 'RESOLVED' ||
    item.status === 'ARCHIVED'
  ) {
    throw new AppError('This item is no longer accepting claims', {
      statusCode: 400,
      code: 'ITEM_UNAVAILABLE',
    });
  }

  if (item.reporterId === authContext.userId) {
    throw new AppError('You cannot submit a claim on your own report', {
      statusCode: 400,
      code: 'SELF_CLAIM_NOT_ALLOWED',
    });
  }

  const existingPending = await prisma.lostFoundClaim.findFirst({
    where: { itemId, claimantId: authContext.userId, status: 'PENDING' },
  });
  if (existingPending) {
    throw new AppError('You already have a pending claim for this item', {
      statusCode: 409,
      code: 'CLAIM_ALREADY_PENDING',
    });
  }

  return prisma.$transaction(async (tx) => {
    const claim = await tx.lostFoundClaim.create({
      data: {
        itemId,
        claimantId: authContext.userId,
        message,
        status: 'PENDING',
      },
      include: {
        claimant: { select: { id: true, name: true } },
      },
    });

    await tx.notification.create({
      data: {
        recipientId: item.reporterId,
        type: 'LOST_FOUND_CLAIM',
        title: `New claim submitted: ${item.title}`,
        body: 'Review the ownership details securely in CampusOS Lost & Found.',
        sourceType: 'LostFoundItem',
        sourceId: itemId,
      },
    });

    return claim;
  });
}

export async function decideClaim(authContext, itemId, claimId, { decision }, meta = {}) {
  const item = await prisma.lostFoundItem.findUnique({ where: { id: itemId } });
  if (!item) {
    throw new AppError('Item report not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  const isModerator = authContext.hasPermission('LOST_FOUND_MODERATE');
  if (item.reporterId !== authContext.userId && !isModerator) {
    throw new AppError('Only the finder/reporter or a moderator can review claims', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }

  const claim = await prisma.lostFoundClaim.findUnique({ where: { id: claimId } });
  if (!claim || claim.itemId !== itemId) {
    throw new AppError('Claim not found for this item', { statusCode: 404, code: 'NOT_FOUND' });
  }

  return prisma.$transaction(async (tx) => {
    const updatedClaim = await tx.lostFoundClaim.update({
      where: { id: claimId },
      data: { status: decision, reviewedById: authContext.userId },
      include: { claimant: { select: { id: true, name: true } } },
    });

    if (decision === 'APPROVED') {
      await tx.lostFoundItem.update({
        where: { id: itemId },
        data: { status: 'CLAIMED' },
      });
    } else if (decision === 'COMPLETED') {
      await tx.lostFoundItem.update({
        where: { id: itemId },
        data: { status: 'RESOLVED', resolvedAt: new Date() },
      });
    }

    await tx.notification.create({
      data: {
        recipientId: claim.claimantId,
        type: 'LOST_FOUND_CLAIM_DECISION',
        title: `Claim ${decision.toLowerCase()}: ${item.title}`,
        body:
          decision === 'APPROVED'
            ? 'Your claim was approved. Follow campus desk handover instructions.'
            : decision === 'COMPLETED'
              ? 'Item handover has been marked completed.'
              : 'Your claim was declined by the reporter or moderator.',
        sourceType: 'LostFoundItem',
        sourceId: itemId,
      },
    });

    await recordAuditLog(
      {
        actorId: authContext.userId,
        action: `LOST_FOUND_CLAIM_${decision}`,
        targetType: 'LostFoundClaim',
        targetId: claimId,
        metadata: { itemId },
        ipAddress: meta.ipAddress || null,
      },
      tx
    );

    return updatedClaim;
  });
}

export async function resolveItem(authContext, itemId, meta = {}) {
  const item = await prisma.lostFoundItem.findUnique({ where: { id: itemId } });
  if (!item) {
    throw new AppError('Item report not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  const isModerator = authContext.hasPermission('LOST_FOUND_MODERATE');
  if (item.reporterId !== authContext.userId && !isModerator) {
    throw new AppError('Only the reporter or moderator can resolve this listing', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.lostFoundItem.update({
      where: { id: itemId },
      data: { status: 'RESOLVED', resolvedAt: new Date() },
      include: ITEM_PUBLIC_INCLUDE,
    });

    await recordAuditLog(
      {
        actorId: authContext.userId,
        action: 'LOST_FOUND_RESOLVED',
        targetType: 'LostFoundItem',
        targetId: itemId,
        ipAddress: meta.ipAddress || null,
      },
      tx
    );

    return updated;
  });
}

export async function moderateItem(authContext, itemId, { status, reason = null }, meta = {}) {
  const item = await prisma.lostFoundItem.findUnique({ where: { id: itemId } });
  if (!item) {
    throw new AppError('Item report not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.lostFoundItem.update({
      where: { id: itemId },
      data: { status },
      include: ITEM_PUBLIC_INCLUDE,
    });

    await recordAuditLog(
      {
        actorId: authContext.userId,
        action: 'LOST_FOUND_MODERATED',
        targetType: 'LostFoundItem',
        targetId: itemId,
        metadata: { status, reason },
        ipAddress: meta.ipAddress || null,
      },
      tx
    );

    return updated;
  });
}
