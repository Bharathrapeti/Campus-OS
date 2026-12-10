import 'dotenv/config';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

const RUN_TAG = `phase9_${Date.now()}`;

describe('Phase 9 Clubs, Coordinator Scope Isolation & Membership Workflows', () => {
  const app = createApp();
  const createdUserIds = [];
  const createdClubIds = [];
  const createdEventIds = [];

  let cseDept;
  let superAdminAgent;
  let coordAAgent;
  let studentAgent;
  let coordAId;
  let studentId;

  async function createVerifiedUser({ name, email, roleName, departmentId = null }) {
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
      await tx.userRole.create({
        data: { userId, roleId: role.id, departmentId },
      });
    });

    return { agent, userId };
  }

  beforeAll(async () => {
    cseDept = await prisma.department.findUniqueOrThrow({ where: { code: 'CSE' } });

    ({ agent: superAdminAgent } = await createVerifiedUser({
      name: 'Super Admin P9',
      email: `${RUN_TAG}_super@campus.edu`,
      roleName: 'SUPER_ADMIN',
    }));

    ({ agent: coordAAgent, userId: coordAId } = await createVerifiedUser({
      name: 'Coordinator A P9',
      email: `${RUN_TAG}_coord@campus.edu`,
      roleName: 'STUDENT',
    }));

    ({ agent: studentAgent, userId: studentId } = await createVerifiedUser({
      name: 'Student Applicant P9',
      email: `${RUN_TAG}_student@campus.edu`,
      roleName: 'STUDENT',
    }));
  }, 30000);

  afterAll(async () => {
    if (createdEventIds.length > 0) {
      await prisma.clubEvent.deleteMany({ where: { eventId: { in: createdEventIds } } });
      await prisma.event.deleteMany({ where: { id: { in: createdEventIds } } });
    }
    if (createdClubIds.length > 0) {
      await prisma.studentAchievement.deleteMany({ where: { sourceId: { in: createdClubIds } } });
      await prisma.activityRecord.deleteMany({ where: { referenceId: { in: createdClubIds } } });
      await prisma.notification.deleteMany({ where: { sourceId: { in: createdClubIds } } });
      await prisma.auditLog.deleteMany({ where: { targetId: { in: createdClubIds } } });
      await prisma.clubMembership.deleteMany({ where: { clubId: { in: createdClubIds } } });
      await prisma.clubPosition.deleteMany({ where: { clubId: { in: createdClubIds } } });
      await prisma.userRole.deleteMany({ where: { clubId: { in: createdClubIds } } });
      await prisma.club.deleteMany({ where: { id: { in: createdClubIds } } });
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

  it('supports club proposal -> admin approval -> coordinator assignment and strictly blocks cross-club management', async () => {
    // Student proposes Club A -> starts PENDING
    const proposeRes = await studentAgent.post('/api/v1/clubs').send({
      name: `AI Society ${RUN_TAG}`,
      category: 'Technical',
      description: 'Student society exploring applied machine learning and engineering.',
      departmentId: cseDept.id,
    });
    expect(proposeRes.status).toBe(201);
    const clubAId = proposeRes.body.data.club.id;
    createdClubIds.push(clubAId);
    expect(proposeRes.body.data.club.status).toBe('PENDING');

    // Pending club hidden from public discover list
    const discoverBefore = await studentAgent.get('/api/v1/clubs');
    expect(discoverBefore.body.data.items.some((c) => c.id === clubAId)).toBe(false);

    // Super Admin approves Club A and creates Club B directly
    const approveA = await superAdminAgent.post(`/api/v1/clubs/${clubAId}/approve`);
    expect(approveA.status).toBe(200);
    expect(approveA.body.data.club.status).toBe('ACTIVE');

    const createB = await superAdminAgent.post('/api/v1/clubs').send({
      name: `Drama Guild ${RUN_TAG}`,
      category: 'Cultural',
      description: 'Campus theatre and performing arts club.',
    });
    expect(createB.status).toBe(201);
    const clubBId = createB.body.data.club.id;
    createdClubIds.push(clubBId);

    // Assign coordA as coordinator for Club A only
    const assignRes = await superAdminAgent
      .post(`/api/v1/clubs/${clubAId}/coordinators`)
      .send({ userId: coordAId });
    expect(assignRes.status).toBe(201);

    // Coordinator A can edit Club A and create a leadership position
    const editARes = await coordAAgent
      .patch(`/api/v1/clubs/${clubAId}`)
      .send({ contactPolicy: 'Contact club desk on Fridays.' });
    expect(editARes.status).toBe(200);

    const posRes = await coordAAgent
      .post(`/api/v1/clubs/${clubAId}/positions`)
      .send({ title: 'Technical Lead' });
    expect(posRes.status).toBe(201);
    const positionId = posRes.body.data.position.id;

    // Coordinator A CANNOT edit Club B, create positions in Club B, view Club B apps, or create Club B events
    const editBRes = await coordAAgent
      .patch(`/api/v1/clubs/${clubBId}`)
      .send({ description: 'Unauthorized edit attempt on Club B.' });
    expect(editBRes.status).toBe(403);

    const appsBRes = await coordAAgent.get(`/api/v1/clubs/${clubBId}/applications`);
    expect(appsBRes.status).toBe(403);

    const now = Date.now();
    const clubBEventAttempt = await coordAAgent.post('/api/v1/events').send({
      title: 'Unauthorized Club B Event',
      description: 'Attempting to create event for unrelated club.',
      category: 'Cultural',
      venue: 'Stage',
      clubId: clubBId,
      capacity: 30,
      startAt: new Date(now + 3600000).toISOString(),
      endAt: new Date(now + 7200000).toISOString(),
      registrationDeadline: new Date(now + 1800000).toISOString(),
    });
    expect(clubBEventAttempt.status).toBe(403);

    // Coordinator A CAN create an event for Club A
    const clubAEventRes = await coordAAgent.post('/api/v1/events').send({
      title: `AI Society Meetup ${RUN_TAG}`,
      description: 'Weekly technical paper reading session.',
      category: 'Technical',
      venue: 'CSE 201',
      clubId: clubAId,
      capacity: 40,
      startAt: new Date(now + 3600000).toISOString(),
      endAt: new Date(now + 7200000).toISOString(),
      registrationDeadline: new Date(now + 1800000).toISOString(),
    });
    expect(clubAEventRes.status).toBe(201);
    createdEventIds.push(clubAEventRes.body.data.event.id);

    // Student applies to Club A and Club B; duplicate application rejected
    const applyA = await studentAgent.post(`/api/v1/clubs/${clubAId}/applications`);
    expect(applyA.status).toBe(201);
    const appAId = applyA.body.data.application.id;

    const dupApply = await studentAgent.post(`/api/v1/clubs/${clubAId}/applications`);
    expect(dupApply.status).toBe(409);

    const applyB = await studentAgent.post(`/api/v1/clubs/${clubBId}/applications`);
    expect(applyB.status).toBe(201);
    const appBId = applyB.body.data.application.id;

    // Coordinator A cannot decide Club B's application
    const crossDecide = await coordAAgent
      .post(`/api/v1/clubs/${clubBId}/applications/${appBId}/decision`)
      .send({ decision: 'ACCEPT' });
    expect(crossDecide.status).toBe(403);

    // Coordinator A accepts Student into Club A with position -> records activity + verified achievement + notification
    const acceptRes = await coordAAgent
      .post(`/api/v1/clubs/${clubAId}/applications/${appAId}/decision`)
      .send({ decision: 'ACCEPT', positionId });
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.data.membership.status).toBe('ACTIVE');
    expect(acceptRes.body.data.membership.position.title).toBe('Technical Lead');

    const [achievement, activity, notif] = await Promise.all([
      prisma.studentAchievement.findFirst({
        where: { userId: studentId, sourceType: 'Club', sourceId: clubAId },
      }),
      prisma.activityRecord.findFirst({
        where: { userId: studentId, referenceType: 'Club', referenceId: clubAId },
      }),
      prisma.notification.findFirst({
        where: { recipientId: studentId, sourceType: 'Club', sourceId: clubAId },
      }),
    ]);

    expect(achievement).toBeTruthy();
    expect(achievement.verificationStatus).toBe('VERIFIED');
    expect(activity).toBeTruthy();
    expect(notif).toBeTruthy();
  });
});
