import 'dotenv/config';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import app from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

const RUN_TAG = `phase3_test_${Date.now()}`;

describe('Phase 3 PostgreSQL & Prisma integrity tests', () => {
  const createdUserIds = [];
  const createdEventIds = [];

  afterAll(async () => {
    if (createdEventIds.length > 0) {
      await prisma.eventRegistration.deleteMany({
        where: { eventId: { in: createdEventIds } },
      });
      await prisma.event.deleteMany({
        where: { id: { in: createdEventIds } },
      });
    }
    if (createdUserIds.length > 0) {
      await prisma.studentProfile.deleteMany({
        where: { userId: { in: createdUserIds } },
      });
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
    await prisma.$disconnect();
  });

  it('verifies seeded roles, permissions, and dev departments exist', async () => {
    const [roleCount, permissionCount, deptCount] = await Promise.all([
      prisma.role.count(),
      prisma.permission.count(),
      prisma.department.count(),
    ]);

    expect(roleCount).toBe(5);
    expect(permissionCount).toBe(26);
    expect(deptCount).toBeGreaterThanOrEqual(4);
  });

  it('GET /api/v1/health/db verifies live PostgreSQL connectivity', async () => {
    const response = await request(app).get('/api/v1/health/db');

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data).toMatchObject({
      status: 'ok',
      database: 'connected',
    });
  });

  it('creates relational records and enforces unique (eventId, userId) constraint', async () => {
    const cseDept = await prisma.department.findUniqueOrThrow({ where: { code: 'CSE' } });

    const studentUser = await prisma.user.create({
      data: {
        name: 'Phase3 Test Student',
        email: `${RUN_TAG}_student@campusos.local`,
        accountStatus: 'ACTIVE',
        emailVerified: true,
        studentProfile: {
          create: {
            studentIdentifier: `STU_${RUN_TAG}`,
            departmentId: cseDept.id,
            academicYear: 2,
            programme: 'B.Tech CSE',
            interests: ['Systems'],
            skills: ['PostgreSQL'],
          },
        },
      },
    });
    createdUserIds.push(studentUser.id);

    const now = new Date();
    const event = await prisma.event.create({
      data: {
        title: `Test Event ${RUN_TAG}`,
        description: 'Phase 3 constraint verification event',
        category: 'Workshop',
        venue: 'Main Auditorium',
        organizerId: studentUser.id,
        departmentId: cseDept.id,
        capacity: 50,
        startAt: new Date(now.getTime() + 86400000),
        endAt: new Date(now.getTime() + 90000000),
        registrationDeadline: new Date(now.getTime() + 43200000),
        status: 'PUBLISHED',
      },
    });
    createdEventIds.push(event.id);

    const reg = await prisma.eventRegistration.create({
      data: {
        eventId: event.id,
        userId: studentUser.id,
        checkInToken: `tok_${RUN_TAG}_1`,
      },
    });
    expect(reg.status).toBe('REGISTERED');

    await expect(
      prisma.eventRegistration.create({
        data: {
          eventId: event.id,
          userId: studentUser.id,
          checkInToken: `tok_${RUN_TAG}_2`,
        },
      })
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('rolls back partial writes when a Prisma transaction fails', async () => {
    const rollbackEmail = `${RUN_TAG}_rollback@campusos.local`;

    await expect(
      prisma.$transaction(async (tx) => {
        await tx.user.create({
          data: {
            name: 'Rollback Test User',
            email: rollbackEmail,
          },
        });
        throw new Error('Intentional rollback trigger');
      })
    ).rejects.toThrow('Intentional rollback trigger');

    const persisted = await prisma.user.findUnique({ where: { email: rollbackEmail } });
    expect(persisted).toBeNull();
  });
});
