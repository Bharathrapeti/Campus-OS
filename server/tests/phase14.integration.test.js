import 'dotenv/config';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { toCsv } from '../src/modules/analytics/analytics.service.js';

const RUN_TAG = `phase14_${Date.now()}`;

describe('Phase 14 Achievements Portfolio, Role-Scoped Analytics & Audit Logs', () => {
  const app = createApp();
  const createdUserIds = [];
  const createdEventIds = [];
  const createdAchievementIds = [];

  let cseDept;
  let eceDept;
  let superAdminAgent;
  let cseDeptAdminAgent;
  let cseFacultyAgent;
  let cseStudentAgent;
  let eceStudentAgent;

  let cseStudentId;
  let eceStudentId;

  async function createVerifiedUser({
    name,
    email,
    roleName,
    departmentId = null,
    onboarding = null,
  }) {
    const agent = request.agent(app);
    const reg = await agent.post('/api/v1/auth/register').send({
      name,
      email,
      password: 'Password#1234',
    });
    const userId = reg.body.data.user.id;
    createdUserIds.push(userId);

    if (onboarding) {
      await agent.post('/api/v1/users/me/onboarding').send(onboarding);
    }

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
    eceDept = await prisma.department.findUniqueOrThrow({ where: { code: 'ECE' } });

    ({ agent: superAdminAgent } = await createVerifiedUser({
      name: 'Super Admin P14',
      email: `${RUN_TAG}_super@campus.edu`,
      roleName: 'SUPER_ADMIN',
    }));
    ({ agent: cseDeptAdminAgent } = await createVerifiedUser({
      name: 'CSE Dept Admin P14',
      email: `${RUN_TAG}_cse_admin@campus.edu`,
      roleName: 'DEPARTMENT_ADMIN',
      departmentId: cseDept.id,
    }));
    ({ agent: cseFacultyAgent } = await createVerifiedUser({
      name: 'CSE Faculty P14',
      email: `${RUN_TAG}_cse_fac@campus.edu`,
      roleName: 'FACULTY',
      departmentId: cseDept.id,
    }));
    ({ agent: cseStudentAgent, userId: cseStudentId } = await createVerifiedUser({
      name: 'CSE Student P14',
      email: `${RUN_TAG}_cse_stu@campus.edu`,
      roleName: 'STUDENT',
      onboarding: {
        profileType: 'STUDENT',
        departmentId: cseDept.id,
        studentIdentifier: `STU_CSE_P14_${RUN_TAG}`,
        academicYear: 4,
        programme: 'B.Tech CSE',
      },
    }));
    ({ agent: eceStudentAgent, userId: eceStudentId } = await createVerifiedUser({
      name: 'ECE Student P14',
      email: `${RUN_TAG}_ece_stu@campus.edu`,
      roleName: 'STUDENT',
      onboarding: {
        profileType: 'STUDENT',
        departmentId: eceDept.id,
        studentIdentifier: `STU_ECE_P14_${RUN_TAG}`,
        academicYear: 2,
        programme: 'B.Tech ECE',
      },
    }));
  }, 30000);

  afterAll(async () => {
    if (createdAchievementIds.length > 0) {
      await prisma.notification.deleteMany({
        where: { sourceId: { in: createdAchievementIds } },
      });
      await prisma.auditLog.deleteMany({ where: { targetId: { in: createdAchievementIds } } });
      await prisma.studentAchievement.deleteMany({
        where: { id: { in: createdAchievementIds } },
      });
    }
    if (createdEventIds.length > 0) {
      await prisma.eventAttendance.deleteMany({ where: { eventId: { in: createdEventIds } } });
      await prisma.eventRegistration.deleteMany({ where: { eventId: { in: createdEventIds } } });
      await prisma.event.deleteMany({ where: { id: { in: createdEventIds } } });
    }
    if (createdUserIds.length > 0) {
      await prisma.notification.deleteMany({ where: { recipientId: { in: createdUserIds } } });
      await prisma.auditLog.deleteMany({
        where: {
          OR: [{ actorId: { in: createdUserIds } }, { targetId: { in: createdUserIds } }],
        },
      });
      await prisma.refreshToken.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.userRole.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.studentProfile.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await prisma.$disconnect();
  });

  it('issues verified achievements, enforces portfolio visibility, and prevents student self-issuance', async () => {
    const studentAttempt = await cseStudentAgent.post('/api/v1/achievements').send({
      userId: cseStudentId,
      title: 'Self Awarded Prize',
      category: 'Award',
      sourceId: 'fake-1',
    });
    expect(studentAttempt.status).toBe(403);

    const publicAchRes = await cseFacultyAgent.post('/api/v1/achievements').send({
      userId: cseStudentId,
      title: `Best Capstone Project ${RUN_TAG}`,
      category: 'Academic Award',
      sourceType: 'DepartmentAward',
      sourceId: `award_pub_${RUN_TAG}`,
    });
    expect(publicAchRes.status).toBe(201);
    const pubAchId = publicAchRes.body.data.achievement.id;
    createdAchievementIds.push(pubAchId);

    const privateAchRes = await cseFacultyAgent.post('/api/v1/achievements').send({
      userId: cseStudentId,
      title: `Confidential Merit Grant ${RUN_TAG}`,
      category: 'Scholarship',
      sourceType: 'DepartmentAward',
      sourceId: `award_priv_${RUN_TAG}`,
    });
    const privAchId = privateAchRes.body.data.achievement.id;
    createdAchievementIds.push(privAchId);

    // Other student cannot toggle CSE student's achievement visibility
    const crossToggle = await eceStudentAgent
      .patch(`/api/v1/achievements/${privAchId}/visibility`)
      .send({ isPublic: false });
    expect(crossToggle.status).toBe(404);

    // Owner hides private achievement
    const ownToggle = await cseStudentAgent
      .patch(`/api/v1/achievements/${privAchId}/visibility`)
      .send({ isPublic: false });
    expect(ownToggle.status).toBe(200);
    expect(ownToggle.body.data.achievement.isPublic).toBe(false);

    // Public portfolio view exposes ONLY public verified achievements to peers
    const peerPortfolio = await eceStudentAgent.get(
      `/api/v1/achievements/portfolio/${cseStudentId}`
    );
    expect(peerPortfolio.status).toBe(200);
    const peerAchIds = peerPortfolio.body.data.achievements.map((a) => a.id);
    expect(peerAchIds).toContain(pubAchId);
    expect(peerAchIds).not.toContain(privAchId);

    // Owner sees both in /achievements/me
    const myPortfolio = await cseStudentAgent.get('/api/v1/achievements/me');
    expect(myPortfolio.status).toBe(200);
    expect(myPortfolio.body.data.achievements.map((a) => a.id)).toEqual(
      expect.arrayContaining([pubAchId, privAchId])
    );
  });

  it('computes role-scoped analytics matching source records, exports safe CSV, and restricts audit logs to SUPER_ADMIN', async () => {
    const now = Date.now();
    const ev = await prisma.event.create({
      data: {
        title: `Analytics CSE Event ${RUN_TAG}`,
        description: 'Event for analytics verification',
        category: 'Seminar',
        venue: 'LH-1',
        organizerId: cseFacultyAgent ? cseStudentId : cseStudentId,
        departmentId: cseDept.id,
        capacity: 10,
        startAt: new Date(now + 10 * 60 * 1000),
        endAt: new Date(now + 60 * 60 * 1000),
        registrationDeadline: new Date(now + 5 * 60 * 1000),
        status: 'PUBLISHED',
      },
    });
    createdEventIds.push(ev.id);

    const reg = await prisma.eventRegistration.create({
      data: {
        eventId: ev.id,
        userId: cseStudentId,
        status: 'REGISTERED',
        checkInToken: `tok_p14_${RUN_TAG}`,
      },
    });
    await prisma.eventAttendance.create({
      data: {
        eventId: ev.id,
        registrationId: reg.id,
        checkedInById: cseStudentId,
      },
    });

    // Student blocked from admin analytics & audit logs
    const stuOverview = await cseStudentAgent.get('/api/v1/admin/analytics/overview');
    expect(stuOverview.status).toBe(403);

    // CSE Dept Admin blocked from ECE analytics and from platform audit logs
    const crossDeptAnalytics = await cseDeptAdminAgent.get(
      `/api/v1/admin/analytics/overview?departmentId=${eceDept.id}`
    );
    expect(crossDeptAnalytics.status).toBe(403);

    const deptAdminAudit = await cseDeptAdminAgent.get('/api/v1/admin/audit-logs');
    expect(deptAdminAudit.status).toBe(403);

    // CSE Dept Admin gets accurate scoped metrics matching underlying DB counts
    const cseOverview = await cseDeptAdminAgent.get('/api/v1/admin/analytics/overview');
    expect(cseOverview.status).toBe(200);
    const [expectedRegCount, expectedAttCount] = await Promise.all([
      prisma.eventRegistration.count({
        where: { status: 'REGISTERED', event: { departmentId: cseDept.id } },
      }),
      prisma.eventAttendance.count({
        where: { event: { departmentId: cseDept.id } },
      }),
    ]);
    expect(cseOverview.body.data.metrics.totalRegistrations).toBe(expectedRegCount);
    expect(cseOverview.body.data.metrics.totalAttendances).toBe(expectedAttCount);

    // Super Admin exports events CSV & accesses audit logs
    const csvRes = await superAdminAgent.get('/api/v1/admin/reports/events?format=csv');
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.text).toContain(`Analytics CSE Event ${RUN_TAG}`);

    // CSV formula injection helper prefixes dangerous leading characters
    const safeCsv = toCsv([{ key: 'title', label: 'Title' }], [{ title: '=CMD|calc' }]);
    expect(safeCsv).toContain("'=CMD|calc");

    const auditRes = await superAdminAgent.get('/api/v1/admin/audit-logs');
    expect(auditRes.status).toBe(200);
    expect(Array.isArray(auditRes.body.data.items)).toBe(true);

    // Verify ECE student id was used cleanly
    expect(eceStudentId).toBeTruthy();
  });
});
