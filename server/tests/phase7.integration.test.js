import 'dotenv/config';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import * as authService from '../src/modules/auth/auth.service.js';
import { deleteLocalUploadIfExists } from '../src/utils/storage.js';

const RUN_TAG = `phase7_${Date.now()}`;
const MINIMAL_PDF_BUFFER = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');

describe('Phase 7 Announcements Workflow, Audience Isolation & Notifications', () => {
  const app = createApp();
  const createdUserIds = [];
  const createdAnnouncementIds = [];
  const createdClubIds = [];
  const createdFileKeys = [];

  let cseDept;
  let eceDept;
  let clubA;
  let superAdminAgent;
  let cseDeptAdminAgent;
  let eceDeptAdminAgent;
  let cseFacultyAgent;
  let cseStudentAgent;
  let eceStudentAgent;
  let clubCoordAgent;

  let cseStudentId;
  let eceStudentId;

  async function createVerifiedUser({
    name,
    email,
    roleName,
    departmentId = null,
    clubId = null,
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
        data: { userId, roleId: role.id, departmentId, clubId },
      });
    });

    await agent.post('/api/v1/auth/login').send({ email, password: 'Password#1234' });
    return { agent, userId };
  }

  beforeAll(async () => {
    cseDept = await prisma.department.findUniqueOrThrow({ where: { code: 'CSE' } });
    eceDept = await prisma.department.findUniqueOrThrow({ where: { code: 'ECE' } });

    clubA = await prisma.club.create({
      data: {
        name: `Coding Club ${RUN_TAG}`,
        slug: `coding-${RUN_TAG}`,
        description: 'Club A for announcement targeting tests',
        category: 'Technical',
        departmentId: cseDept.id,
        status: 'ACTIVE',
      },
    });
    createdClubIds.push(clubA.id);

    ({ agent: superAdminAgent } = await createVerifiedUser({
      name: 'Super Admin P7',
      email: `${RUN_TAG}_super@campus.edu`,
      roleName: 'SUPER_ADMIN',
    }));

    ({ agent: cseDeptAdminAgent } = await createVerifiedUser({
      name: 'CSE Dept Admin P7',
      email: `${RUN_TAG}_cse_admin@campus.edu`,
      roleName: 'DEPARTMENT_ADMIN',
      departmentId: cseDept.id,
    }));

    ({ agent: eceDeptAdminAgent } = await createVerifiedUser({
      name: 'ECE Dept Admin P7',
      email: `${RUN_TAG}_ece_admin@campus.edu`,
      roleName: 'DEPARTMENT_ADMIN',
      departmentId: eceDept.id,
    }));

    ({ agent: cseFacultyAgent } = await createVerifiedUser({
      name: 'CSE Faculty P7',
      email: `${RUN_TAG}_cse_fac@campus.edu`,
      roleName: 'FACULTY',
      departmentId: cseDept.id,
      onboarding: {
        profileType: 'FACULTY',
        departmentId: cseDept.id,
        employeeIdentifier: `FAC_P7_${RUN_TAG}`,
        designation: 'Lecturer',
      },
    }));

    ({ agent: cseStudentAgent, userId: cseStudentId } = await createVerifiedUser({
      name: 'CSE Student P7',
      email: `${RUN_TAG}_cse_stu@campus.edu`,
      roleName: 'STUDENT',
      onboarding: {
        profileType: 'STUDENT',
        departmentId: cseDept.id,
        studentIdentifier: `STU_CSE_P7_${RUN_TAG}`,
        academicYear: 2,
        programme: 'B.Tech CSE',
      },
    }));

    ({ agent: eceStudentAgent, userId: eceStudentId } = await createVerifiedUser({
      name: 'ECE Student P7',
      email: `${RUN_TAG}_ece_stu@campus.edu`,
      roleName: 'STUDENT',
      onboarding: {
        profileType: 'STUDENT',
        departmentId: eceDept.id,
        studentIdentifier: `STU_ECE_P7_${RUN_TAG}`,
        academicYear: 3,
        programme: 'B.Tech ECE',
      },
    }));

    ({ agent: clubCoordAgent } = await createVerifiedUser({
      name: 'Club Coord P7',
      email: `${RUN_TAG}_coord@campus.edu`,
      roleName: 'CLUB_COORDINATOR',
      clubId: clubA.id,
    }));

    // Enroll CSE Student as active member of Club A (ECE Student is NOT a member)
    await prisma.clubMembership.create({
      data: {
        clubId: clubA.id,
        userId: cseStudentId,
        status: 'ACTIVE',
      },
    });
  });

  afterAll(async () => {
    for (const key of createdFileKeys) {
      await deleteLocalUploadIfExists(key);
    }
    if (createdAnnouncementIds.length > 0) {
      await prisma.notification.deleteMany({
        where: { sourceId: { in: createdAnnouncementIds } },
      });
      await prisma.auditLog.deleteMany({
        where: { targetId: { in: createdAnnouncementIds } },
      });
      await prisma.announcement.deleteMany({
        where: { id: { in: createdAnnouncementIds } },
      });
    }
    if (createdUserIds.length > 0) {
      await prisma.clubMembership.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.auditLog.deleteMany({
        where: {
          OR: [{ actorId: { in: createdUserIds } }, { targetId: { in: createdUserIds } }],
        },
      });
      await prisma.fileMetadata.deleteMany({ where: { uploaderId: { in: createdUserIds } } });
      await prisma.refreshToken.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.userRole.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.studentProfile.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.facultyProfile.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    if (createdClubIds.length > 0) {
      await prisma.club.deleteMany({ where: { id: { in: createdClubIds } } });
    }
    await prisma.$disconnect();
    // Keep reference to authService unused warning clean
    expect(typeof authService.registerWithPassword).toBe('function');
  });

  it('prevents students from creating or approving announcements', async () => {
    const createRes = await cseStudentAgent.post('/api/v1/announcements').send({
      title: 'Unauthorized Student Notice',
      body: 'Students cannot author campus announcements.',
      category: 'General',
      priority: 'NORMAL',
      audiences: [{ audienceType: 'ALL' }],
    });
    expect(createRes.status).toBe(403);
  });

  it('enforces draft -> submit -> dept-scoped approve/publish, PDF attachment, notifications, and strict audience isolation', async () => {
    // CSE Faculty drafts announcement targeted strictly to CSE Department
    const draftRes = await cseFacultyAgent.post('/api/v1/announcements').send({
      title: `CSE Lab Maintenance ${RUN_TAG}`,
      body: 'CSE Systems Lab will undergo scheduled maintenance this Friday afternoon.',
      category: 'Department',
      priority: 'HIGH',
      audiences: [{ audienceType: 'DEPARTMENT', departmentId: cseDept.id }],
    });
    expect(draftRes.status).toBe(201);
    const annId = draftRes.body.data.announcement.id;
    createdAnnouncementIds.push(annId);

    // Attach valid PDF
    const attachRes = await cseFacultyAgent
      .post(`/api/v1/announcements/${annId}/attachments`)
      .attach('attachment', MINIMAL_PDF_BUFFER, {
        filename: 'schedule.pdf',
        contentType: 'application/pdf',
      });
    expect(attachRes.status).toBe(201);
    expect(attachRes.body.data.announcement.attachments).toHaveLength(1);

    const fileMeta = await prisma.fileMetadata.findUniqueOrThrow({
      where: { id: attachRes.body.data.announcement.attachments[0].fileMetadata.id },
    });
    createdFileKeys.push(fileMeta.storageKey);

    // Submit for approval
    const submitRes = await cseFacultyAgent.post(`/api/v1/announcements/${annId}/submit`);
    expect(submitRes.status).toBe(200);
    expect(submitRes.body.data.announcement.status).toBe('PENDING_APPROVAL');

    // Before publish: CSE student cannot read pending announcement
    const prePublishRead = await cseStudentAgent.get(`/api/v1/announcements/${annId}`);
    expect(prePublishRead.status).toBe(404);

    // Cross-department admin (ECE) cannot approve CSE announcement
    const crossApprove = await eceDeptAdminAgent
      .post(`/api/v1/announcements/${annId}/approve`)
      .send({ publishNow: true });
    expect(crossApprove.status).toBe(403);

    // CSE Dept Admin approves and publishes
    const approveRes = await cseDeptAdminAgent
      .post(`/api/v1/announcements/${annId}/approve`)
      .send({ publishNow: true });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.announcement.status).toBe('PUBLISHED');

    // CSE student sees announcement in feed AND via GET /:id
    const cseFeed = await cseStudentAgent.get('/api/v1/announcements');
    expect(cseFeed.status).toBe(200);
    expect(cseFeed.body.data.items.some((a) => a.id === annId)).toBe(true);

    const cseDetail = await cseStudentAgent.get(`/api/v1/announcements/${annId}`);
    expect(cseDetail.status).toBe(200);

    // ECE student MUST NOT see CSE announcement in feed or via direct GET /:id
    const eceFeed = await eceStudentAgent.get('/api/v1/announcements');
    expect(eceFeed.status).toBe(200);
    expect(eceFeed.body.data.items.some((a) => a.id === annId)).toBe(false);

    const eceDirect = await eceStudentAgent.get(`/api/v1/announcements/${annId}`);
    expect(eceDirect.status).toBe(404);

    // Notification created for CSE student and NOT for ECE student
    const [cseNotif, eceNotif] = await Promise.all([
      prisma.notification.findFirst({ where: { recipientId: cseStudentId, sourceId: annId } }),
      prisma.notification.findFirst({ where: { recipientId: eceStudentId, sourceId: annId } }),
    ]);
    expect(cseNotif).toBeTruthy();
    expect(eceNotif).toBeNull();
  });

  it('restricts club coordinators to assigned club audience and hides expired announcements', async () => {
    // Coordinator cannot target ALL campus
    const badTargetRes = await clubCoordAgent.post('/api/v1/announcements').send({
      title: 'Global Notice Attempt',
      body: 'Club coordinator trying to target all campus users.',
      category: 'Club',
      priority: 'NORMAL',
      audiences: [{ audienceType: 'ALL' }],
    });
    expect(badTargetRes.status).toBe(403);

    // Coordinator targets Club A, Super Admin approves & publishes
    const clubDraft = await clubCoordAgent.post('/api/v1/announcements').send({
      title: `Club A Hackathon Briefing ${RUN_TAG}`,
      body: 'Mandatory briefing for active Coding Club members tonight.',
      category: 'Club',
      priority: 'NORMAL',
      audiences: [{ audienceType: 'CLUB', clubId: clubA.id }],
    });
    expect(clubDraft.status).toBe(201);
    const clubAnnId = clubDraft.body.data.announcement.id;
    createdAnnouncementIds.push(clubAnnId);

    await clubCoordAgent.post(`/api/v1/announcements/${clubAnnId}/submit`);
    const pubRes = await superAdminAgent
      .post(`/api/v1/announcements/${clubAnnId}/approve`)
      .send({ publishNow: true });
    expect(pubRes.status).toBe(200);

    // Active member (CSE student) can read; non-member (ECE student) gets 404
    const memberRead = await cseStudentAgent.get(`/api/v1/announcements/${clubAnnId}`);
    expect(memberRead.status).toBe(200);

    const nonMemberRead = await eceStudentAgent.get(`/api/v1/announcements/${clubAnnId}`);
    expect(nonMemberRead.status).toBe(404);

    // Expired announcement is hidden from feeds
    const expiredRes = await superAdminAgent.post('/api/v1/announcements').send({
      title: `Expired Notice ${RUN_TAG}`,
      body: 'This notice already expired and must not appear in feed.',
      category: 'General',
      priority: 'LOW',
      publishAt: new Date(Date.now() - 7200000).toISOString(),
      expiresAt: new Date(Date.now() - 3600000).toISOString(),
      audiences: [{ audienceType: 'ALL' }],
    });
    expect(expiredRes.status).toBe(201);
    const expiredId = expiredRes.body.data.announcement.id;
    createdAnnouncementIds.push(expiredId);

    const publishExpiredRes = await superAdminAgent.post(
      `/api/v1/announcements/${expiredId}/publish`
    );
    expect(publishExpiredRes.status).toBe(200);
    const studentFeed = await cseStudentAgent.get('/api/v1/announcements');
    expect(studentFeed.body.data.items.some((a) => a.id === expiredId)).toBe(false);
  });

  it('supports reject with feedback -> edit -> resubmit -> publish', async () => {
    const draft = await cseFacultyAgent.post('/api/v1/announcements').send({
      title: `Campus Seminar ${RUN_TAG}`,
      body: 'Draft seminar announcement awaiting review.',
      category: 'Seminar',
      priority: 'NORMAL',
      audiences: [{ audienceType: 'ALL' }],
    });
    const annId = draft.body.data.announcement.id;
    createdAnnouncementIds.push(annId);

    await cseFacultyAgent.post(`/api/v1/announcements/${annId}/submit`);

    const rejectRes = await superAdminAgent
      .post(`/api/v1/announcements/${annId}/reject`)
      .send({ reason: 'Please add room number and timing details.' });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data.announcement.status).toBe('REJECTED');

    const editRes = await cseFacultyAgent.patch(`/api/v1/announcements/${annId}`).send({
      body: 'Updated seminar announcement: Room LH-102 at 3:00 PM this Thursday.',
    });
    expect(editRes.status).toBe(200);

    await cseFacultyAgent.post(`/api/v1/announcements/${annId}/submit`);
    const approveRes = await superAdminAgent
      .post(`/api/v1/announcements/${annId}/approve`)
      .send({ publishNow: false });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.announcement.status).toBe('APPROVED');

    const publishRes = await cseFacultyAgent.post(`/api/v1/announcements/${annId}/publish`);
    expect(publishRes.status).toBe(200);
    expect(publishRes.body.data.announcement.status).toBe('PUBLISHED');
  });
});
