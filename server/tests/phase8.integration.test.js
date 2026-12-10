import 'dotenv/config';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

const RUN_TAG = `phase8_${Date.now()}`;

describe('Phase 8 Events, Concurrency Capacity, QR Check-In & Certificates', () => {
  const app = createApp();
  const createdUserIds = [];
  const createdEventIds = [];

  let cseDept;
  let eceDept;
  let superAdminAgent;
  let cseDeptAdminAgent;
  let eceDeptAdminAgent;
  let cseFacultyAgent;
  let otherFacultyAgent;
  let eceStudentAgent;
  const cseStudentAgents = [];
  const cseStudentIds = [];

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
      name: 'Super Admin P8',
      email: `${RUN_TAG}_super@campus.edu`,
      roleName: 'SUPER_ADMIN',
    }));

    ({ agent: cseDeptAdminAgent } = await createVerifiedUser({
      name: 'CSE Dept Admin P8',
      email: `${RUN_TAG}_cse_admin@campus.edu`,
      roleName: 'DEPARTMENT_ADMIN',
      departmentId: cseDept.id,
    }));

    ({ agent: eceDeptAdminAgent } = await createVerifiedUser({
      name: 'ECE Dept Admin P8',
      email: `${RUN_TAG}_ece_admin@campus.edu`,
      roleName: 'DEPARTMENT_ADMIN',
      departmentId: eceDept.id,
    }));

    ({ agent: cseFacultyAgent } = await createVerifiedUser({
      name: 'CSE Faculty P8',
      email: `${RUN_TAG}_cse_fac@campus.edu`,
      roleName: 'FACULTY',
      departmentId: cseDept.id,
      onboarding: {
        profileType: 'FACULTY',
        departmentId: cseDept.id,
        employeeIdentifier: `FAC1_P8_${RUN_TAG}`,
        designation: 'Assistant Professor',
      },
    }));

    ({ agent: otherFacultyAgent } = await createVerifiedUser({
      name: 'ECE Faculty P8',
      email: `${RUN_TAG}_ece_fac@campus.edu`,
      roleName: 'FACULTY',
      departmentId: eceDept.id,
      onboarding: {
        profileType: 'FACULTY',
        departmentId: eceDept.id,
        employeeIdentifier: `FAC2_P8_${RUN_TAG}`,
        designation: 'Assistant Professor',
      },
    }));

    ({ agent: eceStudentAgent } = await createVerifiedUser({
      name: 'ECE Student P8',
      email: `${RUN_TAG}_ece_stu@campus.edu`,
      roleName: 'STUDENT',
      onboarding: {
        profileType: 'STUDENT',
        departmentId: eceDept.id,
        studentIdentifier: `STU_ECE_P8_${RUN_TAG}`,
        academicYear: 2,
        programme: 'B.Tech ECE',
      },
    }));

    for (let i = 0; i < 5; i++) {
      const { agent, userId } = await createVerifiedUser({
        name: `CSE Student ${i + 1}`,
        email: `${RUN_TAG}_cse_stu_${i}@campus.edu`,
        roleName: 'STUDENT',
        onboarding: {
          profileType: 'STUDENT',
          departmentId: cseDept.id,
          studentIdentifier: `STU_CSE_P8_${i}_${RUN_TAG}`,
          academicYear: 2,
          programme: 'B.Tech CSE',
        },
      });
      cseStudentAgents.push(agent);
      cseStudentIds.push(userId);
    }
  }, 30000);

  afterAll(async () => {
    if (createdEventIds.length > 0) {
      await prisma.studentAchievement.deleteMany({
        where: { sourceId: { in: createdEventIds } },
      });
      await prisma.activityRecord.deleteMany({
        where: { referenceId: { in: createdEventIds } },
      });
      await prisma.notification.deleteMany({
        where: { sourceId: { in: createdEventIds } },
      });
      await prisma.auditLog.deleteMany({
        where: { targetId: { in: createdEventIds } },
      });
      await prisma.eventCertificate.deleteMany({ where: { eventId: { in: createdEventIds } } });
      await prisma.eventAttendance.deleteMany({ where: { eventId: { in: createdEventIds } } });
      await prisma.eventRegistration.deleteMany({ where: { eventId: { in: createdEventIds } } });
      await prisma.event.deleteMany({ where: { id: { in: createdEventIds } } });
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
      await prisma.facultyProfile.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await prisma.$disconnect();
  });

  it('enforces capacity under simultaneous concurrent registrations and rejects duplicates and ineligible users', async () => {
    const now = Date.now();
    // Student cannot create event
    const studentCreate = await cseStudentAgents[0].post('/api/v1/events').send({
      title: 'Unauthorized Event',
      description: 'Students should not be able to create events directly.',
      category: 'Talk',
      venue: 'Room 101',
      capacity: 10,
      startAt: new Date(now + 3600000).toISOString(),
      endAt: new Date(now + 7200000).toISOString(),
      registrationDeadline: new Date(now + 1800000).toISOString(),
    });
    expect(studentCreate.status).toBe(403);

    // CSE Faculty creates event with capacity=2 restricted to CSE department
    const createRes = await cseFacultyAgent.post('/api/v1/events').send({
      title: `Concurrent Systems Lab ${RUN_TAG}`,
      description: 'Hands-on PostgreSQL locking lab for CSE students.',
      category: 'Workshop',
      venue: 'CSE Seminar Hall',
      departmentId: cseDept.id,
      eligibilityJson: { departmentIds: [cseDept.id] },
      capacity: 2,
      waitlistEnabled: false,
      startAt: new Date(now + 30 * 60 * 1000).toISOString(),
      endAt: new Date(now + 120 * 60 * 1000).toISOString(),
      registrationDeadline: new Date(now + 20 * 60 * 1000).toISOString(),
    });
    expect(createRes.status).toBe(201);
    const eventId = createRes.body.data.event.id;
    createdEventIds.push(eventId);

    await cseFacultyAgent.post(`/api/v1/events/${eventId}/submit`);

    // Cross-department admin cannot approve CSE event
    const crossApprove = await eceDeptAdminAgent.post(`/api/v1/events/${eventId}/approve`);
    expect(crossApprove.status).toBe(403);

    // CSE Dept Admin approves & publishes
    const approveRes = await cseDeptAdminAgent.post(`/api/v1/events/${eventId}/approve`);
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.event.status).toBe('PUBLISHED');

    // Ineligible ECE student is rejected
    const ineligibleRes = await eceStudentAgent.post(`/api/v1/events/${eventId}/register`);
    expect(ineligibleRes.status).toBe(403);
    expect(ineligibleRes.body.error.code).toBe('INELIGIBLE_FOR_EVENT');

    // 5 eligible CSE students attempt simultaneous registration for capacity=2
    const results = await Promise.all(
      cseStudentAgents.map((agent) => agent.post(`/api/v1/events/${eventId}/register`))
    );

    const successes = results.filter((r) => r.status === 201);
    const fullFailures = results.filter(
      (r) => r.status === 409 && r.body.error.code === 'EVENT_CAPACITY_FULL'
    );

    expect(successes).toHaveLength(2);
    expect(fullFailures).toHaveLength(3);

    // Confirm DB count never exceeds capacity=2
    const dbCount = await prisma.eventRegistration.count({
      where: { eventId, status: 'REGISTERED' },
    });
    expect(dbCount).toBe(2);

    // Duplicate registration attempt by an already-registered student must fail
    const registeredIndex = results.findIndex((r) => r.status === 201);
    const dupRes = await cseStudentAgents[registeredIndex].post(
      `/api/v1/events/${eventId}/register`
    );
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('ALREADY_REGISTERED');
  });

  it('promotes waitlisted participant when a registered student cancels', async () => {
    const now = Date.now();
    const createRes = await superAdminAgent.post('/api/v1/events').send({
      title: `Waitlist Promotion Workshop ${RUN_TAG}`,
      description: 'Testing automatic waitlist promotion on cancellation.',
      category: 'Workshop',
      venue: 'Room 204',
      capacity: 1,
      waitlistEnabled: true,
      startAt: new Date(now + 60 * 60 * 1000).toISOString(),
      endAt: new Date(now + 120 * 60 * 1000).toISOString(),
      registrationDeadline: new Date(now + 30 * 60 * 1000).toISOString(),
    });
    const eventId = createRes.body.data.event.id;
    createdEventIds.push(eventId);
    await superAdminAgent.post(`/api/v1/events/${eventId}/approve`);

    const reg1 = await cseStudentAgents[0].post(`/api/v1/events/${eventId}/register`);
    expect(reg1.status).toBe(201);
    expect(reg1.body.data.registration.status).toBe('REGISTERED');

    const reg2 = await cseStudentAgents[1].post(`/api/v1/events/${eventId}/register`);
    expect(reg2.status).toBe(201);
    expect(reg2.body.data.registration.status).toBe('WAITLISTED');
    expect(reg2.body.data.registration.checkInToken).toBeNull();

    const cancelRes = await cseStudentAgents[0].delete(`/api/v1/events/${eventId}/register`);
    expect(cancelRes.status).toBe(200);

    const promoted = await prisma.eventRegistration.findUniqueOrThrow({
      where: { eventId_userId: { eventId, userId: cseStudentIds[1] } },
    });
    expect(promoted.status).toBe('REGISTERED');
    expect(promoted.tokenRevoked).toBe(false);
    expect(promoted.checkInToken).toBeTruthy();
  });

  it('validates QR check-in security (unauthorized scanner, time window, expired token, duplicate scan) and issues certificates only to attendees', async () => {
    const now = Date.now();

    // Event 1: currently within check-in window (starts in 15 min)
    const ev1Res = await cseFacultyAgent.post('/api/v1/events').send({
      title: `Live QR Check-In Event ${RUN_TAG}`,
      description: 'Testing server-side QR token validation and certificates.',
      category: 'Seminar',
      venue: 'Auditorium',
      departmentId: cseDept.id,
      capacity: 10,
      startAt: new Date(now + 15 * 60 * 1000).toISOString(),
      endAt: new Date(now + 120 * 60 * 1000).toISOString(),
      registrationDeadline: new Date(now + 10 * 60 * 1000).toISOString(),
    });
    const ev1Id = ev1Res.body.data.event.id;
    createdEventIds.push(ev1Id);
    await cseDeptAdminAgent.post(`/api/v1/events/${ev1Id}/approve`);

    // Event 2: future event outside check-in window (5 days away)
    const ev2Res = await cseFacultyAgent.post('/api/v1/events').send({
      title: `Future Event ${RUN_TAG}`,
      description: 'Outside check-in window test event.',
      category: 'Seminar',
      venue: 'Hall B',
      departmentId: cseDept.id,
      capacity: 10,
      startAt: new Date(now + 5 * 24 * 60 * 60 * 1000).toISOString(),
      endAt: new Date(now + 5 * 24 * 60 * 60 * 1000 + 3600000).toISOString(),
      registrationDeadline: new Date(now + 4 * 24 * 60 * 60 * 1000).toISOString(),
    });
    const ev2Id = ev2Res.body.data.event.id;
    createdEventIds.push(ev2Id);
    await cseDeptAdminAgent.post(`/api/v1/events/${ev2Id}/approve`);

    // Two students register for Event 1; Student 2 also registers for Event 2
    const r1 = await cseStudentAgents[0].post(`/api/v1/events/${ev1Id}/register`);
    const r2 = await cseStudentAgents[1].post(`/api/v1/events/${ev1Id}/register`);
    const r2Ev2 = await cseStudentAgents[1].post(`/api/v1/events/${ev2Id}/register`);

    const token1 = r1.body.data.registration.checkInToken;
    const token2 = r2.body.data.registration.checkInToken;
    const tokenEv2 = r2Ev2.body.data.registration.checkInToken;

    // Student cannot call check-in endpoint
    const studentScan = await cseStudentAgents[0]
      .post(`/api/v1/events/${ev1Id}/check-in`)
      .send({ token: token1 });
    expect(studentScan.status).toBe(403);

    // Unrelated ECE faculty organizer cannot scan CSE event
    const unauthorizedOrgScan = await otherFacultyAgent
      .post(`/api/v1/events/${ev1Id}/check-in`)
      .send({ token: token1 });
    expect(unauthorizedOrgScan.status).toBe(403);

    // Token from Event 2 cannot be used on Event 1
    const crossEventScan = await cseFacultyAgent
      .post(`/api/v1/events/${ev1Id}/check-in`)
      .send({ token: tokenEv2 });
    expect(crossEventScan.status).toBe(400);
    expect(crossEventScan.body.error.code).toBe('INVALID_CHECKIN_TOKEN');

    // Scanning Event 2 outside time window fails
    const earlyScan = await cseFacultyAgent
      .post(`/api/v1/events/${ev2Id}/check-in`)
      .send({ token: tokenEv2 });
    expect(earlyScan.status).toBe(400);
    expect(earlyScan.body.error.code).toBe('OUTSIDE_CHECKIN_WINDOW');

    // Force-expire Student 2's Event 1 token and verify server rejects expired token
    await prisma.eventRegistration.update({
      where: { checkInToken: token2 },
      data: { tokenExpiresAt: new Date(now - 60 * 1000) },
    });
    const expiredScan = await cseFacultyAgent
      .post(`/api/v1/events/${ev1Id}/check-in`)
      .send({ token: token2 });
    expect(expiredScan.status).toBe(400);
    expect(expiredScan.body.error.code).toBe('TOKEN_EXPIRED');

    // Valid check-in for Student 1 succeeds once
    const validScan = await cseFacultyAgent
      .post(`/api/v1/events/${ev1Id}/check-in`)
      .send({ token: token1 });
    expect(validScan.status).toBe(200);
    expect(validScan.body.data.participant.id).toBe(cseStudentIds[0]);

    // Duplicate scan of Student 1's token is rejected
    const duplicateScan = await cseFacultyAgent
      .post(`/api/v1/events/${ev1Id}/check-in`)
      .send({ token: token1 });
    expect(duplicateScan.status).toBe(409);
    expect(duplicateScan.body.error.code).toBe('ALREADY_CHECKED_IN');

    // Cannot issue certificate to non-attending Student 2
    const absentCertAttempt = await cseFacultyAgent
      .post(`/api/v1/events/${ev1Id}/certificates`)
      .send({ userIds: [cseStudentIds[1]] });
    expect(absentCertAttempt.status).toBe(400);
    expect(absentCertAttempt.body.error.code).toBe('ATTENDANCE_REQUIRED');

    // Issue certificates to attended participants (Student 1 only)
    const certRes = await cseFacultyAgent.post(`/api/v1/events/${ev1Id}/certificates`).send({});
    expect(certRes.status).toBe(201);
    expect(certRes.body.data.issuedCount).toBe(1);

    // Re-running does not issue duplicate certificates
    const secondCertRes = await cseFacultyAgent
      .post(`/api/v1/events/${ev1Id}/certificates`)
      .send({});
    expect(secondCertRes.status).toBe(201);
    expect(secondCertRes.body.data.issuedCount).toBe(0);

    // Verified StudentAchievement created from Event source
    const achievement = await prisma.studentAchievement.findFirst({
      where: { userId: cseStudentIds[0], sourceType: 'Event', sourceId: ev1Id },
    });
    expect(achievement).toBeTruthy();
    expect(achievement.verificationStatus).toBe('VERIFIED');
  });
});
