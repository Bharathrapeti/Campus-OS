import 'dotenv/config';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

const RUN_TAG = `phase10_${Date.now()}`;

describe('Phase 10 Lost & Found Matching, Claims Privacy & Moderation', () => {
  const app = createApp();
  const createdUserIds = [];
  const createdItemIds = [];

  let finderAgent;
  let ownerAgent;
  let thirdStudentAgent;
  let adminAgent;

  async function createVerifiedUser({ name, email, roleName }) {
    const agent = request.agent(app);
    const reg = await agent.post('/api/v1/auth/register').send({
      name,
      email,
      password: 'Password#1234',
    });
    const userId = reg.body.data.user.id;
    createdUserIds.push(userId);

    const role = await prisma.role.findUniqueOrThrow({ where: { name: roleName } });
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { accountStatus: 'ACTIVE', emailVerified: true },
      });
      await tx.userRole.deleteMany({ where: { userId } });
      await tx.userRole.create({ data: { userId, roleId: role.id } });
    });

    return { agent, userId };
  }

  beforeAll(async () => {
    ({ agent: finderAgent } = await createVerifiedUser({
      name: 'Finder Student P10',
      email: `${RUN_TAG}_finder@campus.edu`,
      roleName: 'STUDENT',
    }));
    ({ agent: ownerAgent } = await createVerifiedUser({
      name: 'Owner Student P10',
      email: `${RUN_TAG}_owner@campus.edu`,
      roleName: 'STUDENT',
    }));
    ({ agent: thirdStudentAgent } = await createVerifiedUser({
      name: 'Peer Student P10',
      email: `${RUN_TAG}_peer@campus.edu`,
      roleName: 'STUDENT',
    }));
    ({ agent: adminAgent } = await createVerifiedUser({
      name: 'Moderator Admin P10',
      email: `${RUN_TAG}_admin@campus.edu`,
      roleName: 'SUPER_ADMIN',
    }));
  }, 30000);

  afterAll(async () => {
    if (createdItemIds.length > 0) {
      await prisma.notification.deleteMany({ where: { sourceId: { in: createdItemIds } } });
      await prisma.auditLog.deleteMany({ where: { targetId: { in: createdItemIds } } });
      await prisma.lostFoundMatch.deleteMany({
        where: {
          OR: [
            { sourceItemId: { in: createdItemIds } },
            { candidateItemId: { in: createdItemIds } },
          ],
        },
      });
      await prisma.lostFoundClaim.deleteMany({ where: { itemId: { in: createdItemIds } } });
      await prisma.lostFoundItem.deleteMany({ where: { id: { in: createdItemIds } } });
    }
    if (createdUserIds.length > 0) {
      await prisma.auditLog.deleteMany({
        where: {
          OR: [{ actorId: { in: createdUserIds } }, { targetId: { in: createdUserIds } }],
        },
      });
      await prisma.refreshToken.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.userRole.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await prisma.$disconnect();
  });

  it('suggests rule-based possible matches without exposing private contact details and enforces claim privacy', async () => {
    const today = new Date().toISOString();

    const foundRes = await finderAgent.post('/api/v1/lost-found').send({
      type: 'FOUND',
      title: `Casio Scientific Calculator ${RUN_TAG}`,
      category: 'Electronics',
      description: 'Black Casio FX-991EX scientific calculator found on desk.',
      location: 'Central Library Second Floor',
      incidentDate: today,
    });
    expect(foundRes.status).toBe(201);
    const foundId = foundRes.body.data.item.id;
    createdItemIds.push(foundId);

    // Private email must NEVER be exposed publicly
    expect(foundRes.body.data.item.reporter.email).toBeUndefined();

    const lostRes = await ownerAgent.post('/api/v1/lost-found').send({
      type: 'LOST',
      title: `Lost Casio Calculator ${RUN_TAG}`,
      category: 'Electronics',
      description: 'Misplaced my black Casio scientific calculator near study desks.',
      location: 'Central Library',
      incidentDate: today,
    });
    expect(lostRes.status).toBe(201);
    const lostId = lostRes.body.data.item.id;
    createdItemIds.push(lostId);

    // Match suggestions include the opposite-type candidate with disclaimer
    const matchesRes = await ownerAgent.get(`/api/v1/lost-found/${lostId}/matches`);
    expect(matchesRes.status).toBe(200);
    expect(matchesRes.body.data.disclaimer).toContain('Possible match');
    expect(matchesRes.body.data.items.some((m) => m.candidateItem.id === foundId)).toBe(true);

    // Owner submits claim on Found item
    const claimRes = await ownerAgent.post(`/api/v1/lost-found/${foundId}/claims`).send({
      message: 'Has a small blue sticker on the back battery cover and initials A.S.',
    });
    expect(claimRes.status).toBe(201);
    const claimId = claimRes.body.data.claim.id;

    // Third unrelated student MUST NOT see the private claim details
    const peerDetail = await thirdStudentAgent.get(`/api/v1/lost-found/${foundId}`);
    expect(peerDetail.status).toBe(200);
    expect(peerDetail.body.data.item.reporter.email).toBeUndefined();
    expect(peerDetail.body.data.item.claims).toEqual([]);

    // Unrelated student cannot approve claims
    const peerDecide = await thirdStudentAgent
      .post(`/api/v1/lost-found/${foundId}/claims/${claimId}/decision`)
      .send({ decision: 'APPROVED' });
    expect(peerDecide.status).toBe(403);

    // Finder approves claim and completes handover
    const approveClaim = await finderAgent
      .post(`/api/v1/lost-found/${foundId}/claims/${claimId}/decision`)
      .send({ decision: 'APPROVED' });
    expect(approveClaim.status).toBe(200);
    expect(approveClaim.body.data.claim.status).toBe('APPROVED');

    const completeClaim = await finderAgent
      .post(`/api/v1/lost-found/${foundId}/claims/${claimId}/decision`)
      .send({ decision: 'COMPLETED' });
    expect(completeClaim.status).toBe(200);

    const resolvedCheck = await finderAgent.get(`/api/v1/lost-found/${foundId}`);
    expect(resolvedCheck.body.data.item.status).toBe('RESOLVED');
  });

  it('allows moderators to remove unsafe listings and denies student moderation', async () => {
    const spamRes = await thirdStudentAgent.post('/api/v1/lost-found').send({
      type: 'FOUND',
      title: `Suspicious Listing ${RUN_TAG}`,
      category: 'Other',
      description: 'Spam listing to verify moderation removal workflow.',
      location: 'Main Gate',
      incidentDate: new Date().toISOString(),
    });
    const itemId = spamRes.body.data.item.id;
    createdItemIds.push(itemId);

    const studentMod = await ownerAgent
      .patch(`/api/v1/lost-found/${itemId}/moderate`)
      .send({ status: 'REMOVED' });
    expect(studentMod.status).toBe(403);

    const adminMod = await adminAgent
      .patch(`/api/v1/lost-found/${itemId}/moderate`)
      .send({ status: 'REMOVED', reason: 'Spam report' });
    expect(adminMod.status).toBe(200);
    expect(adminMod.body.data.item.status).toBe('REMOVED');

    // Removed listing hidden from public list & direct view for peers
    const publicFeed = await ownerAgent.get('/api/v1/lost-found');
    expect(publicFeed.body.data.items.some((i) => i.id === itemId)).toBe(false);

    const peerDirect = await ownerAgent.get(`/api/v1/lost-found/${itemId}`);
    expect(peerDirect.status).toBe(404);
  });
});
