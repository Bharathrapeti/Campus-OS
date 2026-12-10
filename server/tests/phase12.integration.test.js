import 'dotenv/config';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

const RUN_TAG = `phase12_${Date.now()}`;

describe('Phase 12 Opportunities, Eligibility & Explainable Recommendations', () => {
  const app = createApp();
  const createdUserIds = [];
  const createdOppIds = [];

  let cseDept;
  let eceDept;
  let superAdminAgent;
  let cseDeptAdminAgent;
  let eceDeptAdminAgent;
  let cseFacultyAgent;
  let cseStudentAgent;
  let eceStudentAgent;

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
      name: 'Super Admin P12',
      email: `${RUN_TAG}_super@campus.edu`,
      roleName: 'SUPER_ADMIN',
    }));
    ({ agent: cseDeptAdminAgent } = await createVerifiedUser({
      name: 'CSE Dept Admin P12',
      email: `${RUN_TAG}_cse_admin@campus.edu`,
      roleName: 'DEPARTMENT_ADMIN',
      departmentId: cseDept.id,
    }));
    ({ agent: eceDeptAdminAgent } = await createVerifiedUser({
      name: 'ECE Dept Admin P12',
      email: `${RUN_TAG}_ece_admin@campus.edu`,
      roleName: 'DEPARTMENT_ADMIN',
      departmentId: eceDept.id,
    }));
    ({ agent: cseFacultyAgent } = await createVerifiedUser({
      name: 'CSE Faculty P12',
      email: `${RUN_TAG}_cse_fac@campus.edu`,
      roleName: 'FACULTY',
      departmentId: cseDept.id,
    }));
    ({ agent: cseStudentAgent } = await createVerifiedUser({
      name: 'CSE Student P12',
      email: `${RUN_TAG}_cse_stu@campus.edu`,
      roleName: 'STUDENT',
      onboarding: {
        profileType: 'STUDENT',
        departmentId: cseDept.id,
        studentIdentifier: `STU_CSE_P12_${RUN_TAG}`,
        academicYear: 3,
        programme: 'B.Tech CSE',
        interests: ['Distributed Systems'],
        skills: ['React', 'PostgreSQL'],
      },
    }));
    ({ agent: eceStudentAgent } = await createVerifiedUser({
      name: 'ECE Student P12',
      email: `${RUN_TAG}_ece_stu@campus.edu`,
      roleName: 'STUDENT',
      onboarding: {
        profileType: 'STUDENT',
        departmentId: eceDept.id,
        studentIdentifier: `STU_ECE_P12_${RUN_TAG}`,
        academicYear: 3,
        programme: 'B.Tech ECE',
        interests: ['VLSI'],
        skills: ['Verilog'],
      },
    }));
  }, 30000);

  afterAll(async () => {
    if (createdOppIds.length > 0) {
      await prisma.activityRecord.deleteMany({ where: { referenceId: { in: createdOppIds } } });
      await prisma.auditLog.deleteMany({ where: { targetId: { in: createdOppIds } } });
      await prisma.studentBookmark.deleteMany({ where: { opportunityId: { in: createdOppIds } } });
      await prisma.studentApplication.deleteMany({
        where: { opportunityId: { in: createdOppIds } },
      });
      await prisma.opportunitySkill.deleteMany({ where: { opportunityId: { in: createdOppIds } } });
      await prisma.opportunity.deleteMany({ where: { id: { in: createdOppIds } } });
    }
    if (createdUserIds.length > 0) {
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

  it('rejects unsafe external URLs and student publishing, and enforces dept eligibility + explainable recommendations', async () => {
    const deadline = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    const studentCreate = await cseStudentAgent.post('/api/v1/opportunities').send({
      provider: 'Test Corp',
      title: 'Student Unauthorized Opp',
      description: 'Students should not publish opportunities.',
      type: 'INTERNSHIP',
      applicationUrl: 'https://example.com/apply',
      deadline,
    });
    expect(studentCreate.status).toBe(403);

    const badUrl = await cseFacultyAgent.post('/api/v1/opportunities').send({
      provider: 'Evil Corp',
      title: 'XSS Link Opp',
      description: 'Should reject javascript URL schemes.',
      type: 'INTERNSHIP',
      applicationUrl: 'javascript:alert(1)',
      deadline,
    });
    expect(badUrl.status).toBe(400);

    // CSE Faculty creates CSE-scoped opportunity
    const createRes = await cseFacultyAgent.post('/api/v1/opportunities').send({
      provider: 'Campus Systems Lab',
      title: `Distributed Systems Intern ${RUN_TAG}`,
      description: 'Work on distributed systems using React and PostgreSQL.',
      type: 'INTERNSHIP',
      departmentId: cseDept.id,
      isRemote: true,
      applicationUrl: 'https://careers.example.edu/systems-intern',
      deadline,
      requiredSkills: ['React', 'PostgreSQL'],
    });
    expect(createRes.status).toBe(201);
    const oppId = createRes.body.data.opportunity.id;
    createdOppIds.push(oppId);

    await cseFacultyAgent.post(`/api/v1/opportunities/${oppId}/submit`);

    // ECE Admin cannot approve CSE opportunity
    const crossApprove = await eceDeptAdminAgent.post(`/api/v1/opportunities/${oppId}/approve`);
    expect(crossApprove.status).toBe(403);

    // CSE Admin approves & publishes
    const approveRes = await cseDeptAdminAgent.post(`/api/v1/opportunities/${oppId}/approve`);
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.opportunity.status).toBe('PUBLISHED');

    // CSE student sees it in recommended with clear matchReasons; ECE student is excluded
    const cseRecs = await cseStudentAgent.get('/api/v1/opportunities?scope=recommended');
    expect(cseRecs.status).toBe(200);
    const matched = cseRecs.body.data.items.find((o) => o.id === oppId);
    expect(matched).toBeTruthy();
    expect(matched.matchScore).toBe(100);
    expect(matched.matchReasons.some((r) => r.includes('React'))).toBe(true);
    expect(matched.matchReasons.some((r) => r.includes('CSE'))).toBe(true);

    const eceBrowse = await eceStudentAgent.get('/api/v1/opportunities?scope=browse');
    expect(eceBrowse.body.data.items.some((o) => o.id === oppId)).toBe(false);

    const eceDirect = await eceStudentAgent.get(`/api/v1/opportunities/${oppId}`);
    expect(eceDirect.status).toBe(404);

    // Bookmarks & application status tracking
    const bmOn = await cseStudentAgent.post(`/api/v1/opportunities/${oppId}/bookmark`);
    expect(bmOn.status).toBe(200);
    expect(bmOn.body.data.bookmarked).toBe(true);

    const applyRes = await cseStudentAgent
      .post(`/api/v1/opportunities/${oppId}/applications`)
      .send({ status: 'APPLIED', notes: 'Submitted resume' });
    expect(applyRes.status).toBe(201);
    expect(applyRes.body.data.application.status).toBe('APPLIED');

    const updateTrack = await cseStudentAgent
      .patch(`/api/v1/opportunities/${oppId}/applications/me`)
      .send({ status: 'INTERVIEWING' });
    expect(updateTrack.status).toBe(201);
    expect(updateTrack.body.data.application.status).toBe('INTERVIEWING');

    // Expired opportunity is excluded from browse
    const expiredCreate = await superAdminAgent.post('/api/v1/opportunities').send({
      provider: 'Old Org',
      title: `Expired Scholarship ${RUN_TAG}`,
      description: 'Deadline already passed.',
      type: 'SCHOLARSHIP',
      applicationUrl: 'https://example.edu/old',
      deadline: new Date(Date.now() - 86400000).toISOString(),
    });
    const expId = expiredCreate.body.data.opportunity.id;
    createdOppIds.push(expId);
    await superAdminAgent.post(`/api/v1/opportunities/${expId}/approve`);

    const cseBrowseAfter = await cseStudentAgent.get('/api/v1/opportunities?scope=browse');
    expect(cseBrowseAfter.body.data.items.some((o) => o.id === expId)).toBe(false);
  });
});
