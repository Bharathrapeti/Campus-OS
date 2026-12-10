import { prisma } from '../../config/prisma.js';
import { AppError } from '../../errors/AppError.js';
import { recordAuditLog } from '../../utils/audit.js';

const OPPORTUNITY_INCLUDE = {
  department: { select: { id: true, name: true, code: true } },
  publisher: { select: { id: true, name: true, email: true } },
  approver: { select: { id: true, name: true, email: true } },
  requiredSkills: {
    include: {
      skill: { select: { id: true, name: true } },
    },
  },
};

function getDeptAdminIds(authContext) {
  return authContext.roleAssignments
    .filter((ra) => ra.roleName === 'DEPARTMENT_ADMIN' && ra.departmentId)
    .map((ra) => ra.departmentId);
}

function canApproveOpportunityScope(authContext, opportunity) {
  if (authContext.isSuperAdmin) return true;
  if (!authContext.hasPermission('OPPORTUNITY_APPROVE')) return false;
  if (!opportunity.departmentId) return false;
  return getDeptAdminIds(authContext).includes(opportunity.departmentId);
}

function isUserEligibleForOpportunity(authContext, opportunity) {
  if (authContext.isSuperAdmin || opportunity.publisherId === authContext.userId) return true;
  if (canApproveOpportunityScope(authContext, opportunity)) return true;
  if (!opportunity.departmentId) return true;
  return authContext.departmentId === opportunity.departmentId;
}

/**
 * Transparent, explainable rule-based matching comparing opportunity requirements with student profile.
 */
export function computeRecommendation(studentProfile, opportunity) {
  const reasons = [];
  let score = 0;

  const oppSkills = (opportunity.requiredSkills || []).map((os) => os.skill.name);
  const studentSkillsLower = new Set((studentProfile?.skills || []).map((s) => s.toLowerCase()));
  const studentInterestsLower = new Set(
    (studentProfile?.interests || []).map((i) => i.toLowerCase())
  );

  const matchedSkills = oppSkills.filter((skill) => studentSkillsLower.has(skill.toLowerCase()));
  if (matchedSkills.length > 0) {
    const skillRatio = oppSkills.length > 0 ? matchedSkills.length / oppSkills.length : 0;
    score += Math.round(60 * skillRatio);
    reasons.push(`Matches ${matchedSkills.length} required skill(s): ${matchedSkills.join(', ')}`);
  }

  if (opportunity.departmentId && studentProfile?.departmentId === opportunity.departmentId) {
    score += 25;
    reasons.push(`Eligible for your department (${opportunity.department?.code || 'Department'})`);
  } else if (!opportunity.departmentId) {
    score += 10;
    reasons.push('Open to all campus departments');
  }

  const text = `${opportunity.title} ${opportunity.description}`.toLowerCase();
  const matchedInterests = [...studentInterestsLower].filter((interest) => text.includes(interest));
  if (matchedInterests.length > 0) {
    score += 15;
    reasons.push(`Matches interest(s): ${matchedInterests.slice(0, 3).join(', ')}`);
  }

  return {
    matchScore: Math.min(100, score),
    matchReasons: reasons,
  };
}

async function resolveSkillIds(tx, skillNames = []) {
  const uniqueNames = [...new Set(skillNames.map((s) => s.trim()).filter(Boolean))];
  const skillIds = [];

  for (const name of uniqueNames) {
    const existing = await tx.skill.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } },
    });
    if (existing) {
      skillIds.push(existing.id);
    } else {
      const created = await tx.skill.create({ data: { name } });
      skillIds.push(created.id);
    }
  }

  return skillIds;
}

export async function createOpportunity(authContext, input) {
  if (input.departmentId) {
    const dept = await prisma.department.findUnique({ where: { id: input.departmentId } });
    if (!dept || !dept.isActive) {
      throw new AppError('Selected department was not found or is inactive', {
        statusCode: 400,
        code: 'INVALID_DEPARTMENT',
      });
    }
  }

  return prisma.$transaction(async (tx) => {
    const skillIds = await resolveSkillIds(tx, input.requiredSkills);

    return tx.opportunity.create({
      data: {
        provider: input.provider,
        title: input.title,
        description: input.description,
        type: input.type,
        departmentId: input.departmentId || null,
        eligibilityNotes: input.eligibilityNotes || null,
        location: input.location || null,
        isRemote: input.isRemote,
        applicationUrl: input.applicationUrl,
        deadline: input.deadline,
        status: 'DRAFT',
        publisherId: authContext.userId,
        requiredSkills: {
          create: skillIds.map((skillId) => ({ skillId })),
        },
      },
      include: OPPORTUNITY_INCLUDE,
    });
  });
}

export async function updateOpportunity(authContext, opportunityId, input) {
  const existing = await prisma.opportunity.findUnique({ where: { id: opportunityId } });
  if (!existing) {
    throw new AppError('Opportunity not found', { statusCode: 404, code: 'NOT_FOUND' });
  }
  if (existing.publisherId !== authContext.userId && !authContext.isSuperAdmin) {
    throw new AppError('Only the publisher can edit this opportunity', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }
  if (existing.status !== 'DRAFT' && existing.status !== 'REJECTED') {
    throw new AppError('Only DRAFT or REJECTED opportunities can be edited', {
      statusCode: 400,
      code: 'INVALID_STATUS_TRANSITION',
    });
  }

  return prisma.$transaction(async (tx) => {
    let skillPatch = {};
    if (input.requiredSkills !== undefined) {
      await tx.opportunitySkill.deleteMany({ where: { opportunityId } });
      const skillIds = await resolveSkillIds(tx, input.requiredSkills);
      skillPatch = {
        requiredSkills: {
          create: skillIds.map((skillId) => ({ skillId })),
        },
      };
    }

    return tx.opportunity.update({
      where: { id: opportunityId },
      data: {
        ...(input.provider !== undefined ? { provider: input.provider } : {}),
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.type !== undefined ? { type: input.type } : {}),
        ...(input.departmentId !== undefined ? { departmentId: input.departmentId } : {}),
        ...(input.eligibilityNotes !== undefined
          ? { eligibilityNotes: input.eligibilityNotes }
          : {}),
        ...(input.location !== undefined ? { location: input.location } : {}),
        ...(input.isRemote !== undefined ? { isRemote: input.isRemote } : {}),
        ...(input.applicationUrl !== undefined ? { applicationUrl: input.applicationUrl } : {}),
        ...(input.deadline !== undefined ? { deadline: input.deadline } : {}),
        ...skillPatch,
      },
      include: OPPORTUNITY_INCLUDE,
    });
  });
}

export async function submitOpportunity(authContext, opportunityId) {
  const existing = await prisma.opportunity.findUnique({ where: { id: opportunityId } });
  if (!existing) {
    throw new AppError('Opportunity not found', { statusCode: 404, code: 'NOT_FOUND' });
  }
  if (existing.publisherId !== authContext.userId && !authContext.isSuperAdmin) {
    throw new AppError('Forbidden', { statusCode: 403, code: 'FORBIDDEN' });
  }
  if (existing.status !== 'DRAFT' && existing.status !== 'REJECTED') {
    throw new AppError('Only DRAFT or REJECTED opportunities can be submitted', {
      statusCode: 400,
      code: 'INVALID_STATUS_TRANSITION',
    });
  }

  return prisma.opportunity.update({
    where: { id: opportunityId },
    data: { status: 'PENDING_APPROVAL' },
    include: OPPORTUNITY_INCLUDE,
  });
}

export async function approveOpportunity(authContext, opportunityId, meta = {}) {
  const existing = await prisma.opportunity.findUnique({ where: { id: opportunityId } });
  if (!existing) {
    throw new AppError('Opportunity not found', { statusCode: 404, code: 'NOT_FOUND' });
  }
  if (!canApproveOpportunityScope(authContext, existing)) {
    throw new AppError('You do not have approval authority for this opportunity', {
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  }
  if (existing.status !== 'PENDING_APPROVAL' && existing.status !== 'DRAFT') {
    throw new AppError('Only DRAFT or PENDING_APPROVAL opportunities can be published', {
      statusCode: 400,
      code: 'INVALID_STATUS_TRANSITION',
    });
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.opportunity.update({
      where: { id: opportunityId },
      data: {
        status: 'PUBLISHED',
        approverId: authContext.userId,
      },
      include: OPPORTUNITY_INCLUDE,
    });

    await recordAuditLog(
      {
        actorId: authContext.userId,
        action: 'OPPORTUNITY_PUBLISHED',
        targetType: 'Opportunity',
        targetId: opportunityId,
        ipAddress: meta.ipAddress || null,
      },
      tx
    );

    return updated;
  });
}

export async function rejectOpportunity(authContext, opportunityId, meta = {}) {
  const existing = await prisma.opportunity.findUnique({ where: { id: opportunityId } });
  if (!existing) {
    throw new AppError('Opportunity not found', { statusCode: 404, code: 'NOT_FOUND' });
  }
  if (!canApproveOpportunityScope(authContext, existing)) {
    throw new AppError('Forbidden', { statusCode: 403, code: 'FORBIDDEN' });
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.opportunity.update({
      where: { id: opportunityId },
      data: { status: 'REJECTED', approverId: authContext.userId },
      include: OPPORTUNITY_INCLUDE,
    });

    await recordAuditLog(
      {
        actorId: authContext.userId,
        action: 'OPPORTUNITY_REJECTED',
        targetType: 'Opportunity',
        targetId: opportunityId,
        ipAddress: meta.ipAddress || null,
      },
      tx
    );

    return updated;
  });
}

async function enrichOpportunities(opportunities, authContext) {
  if (opportunities.length === 0) return [];
  const oppIds = opportunities.map((o) => o.id);

  const [studentProfile, bookmarks, applications] = await Promise.all([
    prisma.studentProfile.findUnique({
      where: { userId: authContext.userId },
      select: { departmentId: true, skills: true, interests: true },
    }),
    prisma.studentBookmark.findMany({
      where: { userId: authContext.userId, opportunityId: { in: oppIds } },
      select: { opportunityId: true },
    }),
    prisma.studentApplication.findMany({
      where: { userId: authContext.userId, opportunityId: { in: oppIds } },
    }),
  ]);

  const bookmarkSet = new Set(bookmarks.map((b) => b.opportunityId));
  const appMap = new Map(applications.map((a) => [a.opportunityId, a]));

  return opportunities.map((opp) => {
    const rec = computeRecommendation(studentProfile, opp);
    return {
      ...opp,
      skills: opp.requiredSkills.map((rs) => rs.skill.name),
      isBookmarked: bookmarkSet.has(opp.id),
      myApplication: appMap.get(opp.id) || null,
      matchScore: rec.matchScore,
      matchReasons: rec.matchReasons,
    };
  });
}

export async function listOpportunities(
  authContext,
  { scope, type, isRemote, skill, search, page, limit }
) {
  const now = new Date();
  const baseFilters = {
    ...(type ? { type } : {}),
    ...(isRemote !== undefined ? { isRemote } : {}),
    ...(skill
      ? {
          requiredSkills: {
            some: { skill: { name: { equals: skill, mode: 'insensitive' } } },
          },
        }
      : {}),
    ...(search
      ? {
          OR: [
            { title: { contains: search, mode: 'insensitive' } },
            { provider: { contains: search, mode: 'insensitive' } },
            { description: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  let where;
  if (scope === 'mine') {
    if (!authContext.hasPermission('OPPORTUNITY_PUBLISH')) {
      throw new AppError('Forbidden', { statusCode: 403, code: 'FORBIDDEN' });
    }
    where = { ...baseFilters, publisherId: authContext.userId };
  } else if (scope === 'pending') {
    if (!authContext.hasPermission('OPPORTUNITY_APPROVE')) {
      throw new AppError('Forbidden', { statusCode: 403, code: 'FORBIDDEN' });
    }
    const deptAdminIds = getDeptAdminIds(authContext);
    where = {
      ...baseFilters,
      status: 'PENDING_APPROVAL',
      ...(!authContext.isSuperAdmin ? { departmentId: { in: deptAdminIds } } : {}),
    };
  } else if (scope === 'all') {
    if (!authContext.isSuperAdmin) {
      throw new AppError('Forbidden', { statusCode: 403, code: 'FORBIDDEN' });
    }
    where = baseFilters;
  } else if (scope === 'bookmarks') {
    where = {
      ...baseFilters,
      OR: [
        { bookmarks: { some: { userId: authContext.userId } } },
        { applications: { some: { userId: authContext.userId } } },
      ],
    };
  } else {
    where = {
      ...baseFilters,
      status: 'PUBLISHED',
      deadline: { gt: now },
      ...(!authContext.isSuperAdmin
        ? {
            OR: [
              { departmentId: null },
              ...(authContext.departmentId ? [{ departmentId: authContext.departmentId }] : []),
            ],
          }
        : {}),
    };
  }

  const candidates = await prisma.opportunity.findMany({
    where,
    include: OPPORTUNITY_INCLUDE,
    orderBy: { deadline: 'asc' },
  });

  const enriched = await enrichOpportunities(candidates, authContext);

  const ordered =
    scope === 'recommended'
      ? [...enriched].filter((o) => o.matchScore > 0).sort((a, b) => b.matchScore - a.matchScore)
      : enriched;

  const skip = (page - 1) * limit;
  return {
    items: ordered.slice(skip, skip + limit),
    meta: { page, limit, total: ordered.length },
  };
}

export async function getOpportunityById(authContext, opportunityId) {
  const opp = await prisma.opportunity.findUnique({
    where: { id: opportunityId },
    include: OPPORTUNITY_INCLUDE,
  });

  if (!opp) {
    throw new AppError('Opportunity not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  const isPrivileged =
    authContext.isSuperAdmin ||
    opp.publisherId === authContext.userId ||
    canApproveOpportunityScope(authContext, opp);

  if (
    !isPrivileged &&
    (opp.status !== 'PUBLISHED' || !isUserEligibleForOpportunity(authContext, opp))
  ) {
    throw new AppError('Opportunity not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  const [enriched] = await enrichOpportunities([opp], authContext);
  return enriched;
}

export async function toggleBookmark(authContext, opportunityId) {
  const opp = await prisma.opportunity.findUnique({ where: { id: opportunityId } });
  if (!opp || opp.status !== 'PUBLISHED' || !isUserEligibleForOpportunity(authContext, opp)) {
    throw new AppError('Opportunity not found', { statusCode: 404, code: 'NOT_FOUND' });
  }

  const existing = await prisma.studentBookmark.findUnique({
    where: { opportunityId_userId: { opportunityId, userId: authContext.userId } },
  });

  if (existing) {
    await prisma.studentBookmark.delete({ where: { id: existing.id } });
    return { bookmarked: false };
  }

  await prisma.studentBookmark.create({
    data: { opportunityId, userId: authContext.userId },
  });
  return { bookmarked: true };
}

export async function upsertApplication(authContext, opportunityId, { status, notes = null }) {
  const opp = await prisma.opportunity.findUnique({ where: { id: opportunityId } });
  if (
    !opp ||
    opp.status !== 'PUBLISHED' ||
    opp.deadline <= new Date() ||
    !isUserEligibleForOpportunity(authContext, opp)
  ) {
    throw new AppError('Opportunity is unavailable or outside your eligibility scope', {
      statusCode: 404,
      code: 'OPPORTUNITY_UNAVAILABLE',
    });
  }

  return prisma.$transaction(async (tx) => {
    const application = await tx.studentApplication.upsert({
      where: { opportunityId_userId: { opportunityId, userId: authContext.userId } },
      update: { status, ...(notes !== undefined ? { notes } : {}) },
      create: {
        opportunityId,
        userId: authContext.userId,
        status,
        notes,
      },
    });

    if (status === 'APPLIED') {
      await tx.activityRecord.create({
        data: {
          userId: authContext.userId,
          activityType: 'OPPORTUNITY_APPLIED',
          referenceType: 'Opportunity',
          referenceId: opportunityId,
          summary: `Tracked application for ${opp.title} (${opp.provider})`,
        },
      });
    }

    return application;
  });
}
