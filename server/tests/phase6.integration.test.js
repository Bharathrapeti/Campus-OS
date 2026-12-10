import 'dotenv/config';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import * as authService from '../src/modules/auth/auth.service.js';
import { deleteLocalUploadIfExists } from '../src/utils/storage.js';

const RUN_TAG = `phase6_${Date.now()}`;

// Minimal valid 1x1 PNG binary
const VALID_PNG_BUFFER = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
);

describe('Phase 6 Profiles, Avatar Upload, Student Directory & Department CRUD', () => {
  const app = createApp();
  const createdUserIds = [];
  const createdDeptIds = [];
  const createdFileKeys = [];

  let cseDept;
  let eceDept;
  let superAdminAgent;
  let cseFacultyAgent;
  let cseStudentAgent;
  let cseStudentId;
  let eceStudentId;

  beforeAll(async () => {
    cseDept = await prisma.department.findUniqueOrThrow({ where: { code: 'CSE' } });
    eceDept = await prisma.department.findUniqueOrThrow({ where: { code: 'ECE' } });

    const superRole = await prisma.role.findUniqueOrThrow({ where: { name: 'SUPER_ADMIN' } });
    const facultyRole = await prisma.role.findUniqueOrThrow({ where: { name: 'FACULTY' } });

    // Super Admin
    const adminReg = await authService.registerWithPassword({
      name: 'Phase6 Super Admin',
      email: `${RUN_TAG}_admin@campus.edu`,
      password: 'Password#1234',
    });
    createdUserIds.push(adminReg.user.id);
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: adminReg.user.id },
        data: { accountStatus: 'ACTIVE', emailVerified: true },
      });
      await tx.userRole.deleteMany({ where: { userId: adminReg.user.id } });
      await tx.userRole.create({ data: { userId: adminReg.user.id, roleId: superRole.id } });
    });
    superAdminAgent = request.agent(app);
    await superAdminAgent
      .post('/api/v1/auth/login')
      .send({ email: adminReg.user.email, password: 'Password#1234' });

    // CSE Faculty
    cseFacultyAgent = request.agent(app);
    const facReg = await cseFacultyAgent.post('/api/v1/auth/register').send({
      name: 'CSE Faculty',
      email: `${RUN_TAG}_faculty@campus.edu`,
      password: 'Password#1234',
    });
    createdUserIds.push(facReg.body.data.user.id);
    await cseFacultyAgent.post('/api/v1/users/me/onboarding').send({
      profileType: 'FACULTY',
      departmentId: cseDept.id,
      employeeIdentifier: `FAC_${RUN_TAG}`,
      designation: 'Professor',
    });
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: facReg.body.data.user.id },
        data: { accountStatus: 'ACTIVE', emailVerified: true },
      });
      await tx.userRole.deleteMany({ where: { userId: facReg.body.data.user.id } });
      await tx.userRole.create({
        data: {
          userId: facReg.body.data.user.id,
          roleId: facultyRole.id,
          departmentId: cseDept.id,
        },
      });
    });

    // CSE Student
    cseStudentAgent = request.agent(app);
    const stu1Reg = await cseStudentAgent.post('/api/v1/auth/register').send({
      name: 'CSE Active Student',
      email: `${RUN_TAG}_cse_stu@campus.edu`,
      password: 'Password#1234',
    });
    cseStudentId = stu1Reg.body.data.user.id;
    createdUserIds.push(cseStudentId);
    await cseStudentAgent.post('/api/v1/users/me/onboarding').send({
      profileType: 'STUDENT',
      departmentId: cseDept.id,
      studentIdentifier: `STU_CSE_${RUN_TAG}`,
      academicYear: 2,
      programme: 'B.Tech CSE',
      interests: ['Systems'],
      skills: ['React'],
    });
    await prisma.user.update({
      where: { id: cseStudentId },
      data: { accountStatus: 'ACTIVE', emailVerified: true },
    });

    // ECE Student
    const eceAgent = request.agent(app);
    const stu2Reg = await eceAgent.post('/api/v1/auth/register').send({
      name: 'ECE Active Student',
      email: `${RUN_TAG}_ece_stu@campus.edu`,
      password: 'Password#1234',
    });
    eceStudentId = stu2Reg.body.data.user.id;
    createdUserIds.push(eceStudentId);
    await eceAgent.post('/api/v1/users/me/onboarding').send({
      profileType: 'STUDENT',
      departmentId: eceDept.id,
      studentIdentifier: `STU_ECE_${RUN_TAG}`,
      academicYear: 3,
      programme: 'B.Tech ECE',
    });
    await prisma.user.update({
      where: { id: eceStudentId },
      data: { accountStatus: 'ACTIVE', emailVerified: true },
    });
  });

  afterAll(async () => {
    for (const key of createdFileKeys) {
      await deleteLocalUploadIfExists(key);
    }
    if (createdUserIds.length > 0) {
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
    if (createdDeptIds.length > 0) {
      await prisma.auditLog.deleteMany({ where: { targetId: { in: createdDeptIds } } });
      await prisma.department.deleteMany({ where: { id: { in: createdDeptIds } } });
    }
    await prisma.$disconnect();
  });

  it('enforces field-level permissions on PATCH /api/v1/users/me', async () => {
    const allowedRes = await cseStudentAgent.patch('/api/v1/users/me').send({
      name: 'CSE Student Updated',
      bio: 'Building CampusOS',
      interests: ['Distributed Systems', 'Security'],
      skills: ['React', 'PostgreSQL'],
    });
    expect(allowedRes.status).toBe(200);
    expect(allowedRes.body.data.user.name).toBe('CSE Student Updated');
    expect(allowedRes.body.data.user.studentProfile.skills).toEqual(['React', 'PostgreSQL']);

    // Restricted fields must be rejected
    const restrictedRes = await cseStudentAgent.patch('/api/v1/users/me').send({
      studentIdentifier: 'HACKED-ID',
      accountStatus: 'DISABLED',
    });
    expect(restrictedRes.status).toBe(400);
    expect(restrictedRes.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('validates image magic bytes on avatar upload and serves uploaded image safely', async () => {
    // Disguised text file claiming image/png must be rejected
    const fakePngRes = await cseStudentAgent
      .post('/api/v1/users/me/avatar')
      .attach('avatar', Buffer.from('not-a-real-png-script'), {
        filename: 'payload.png',
        contentType: 'image/png',
      });
    expect(fakePngRes.status).toBe(400);
    expect(fakePngRes.body.error.code).toBe('UNSUPPORTED_FILE_TYPE');

    // Valid PNG succeeds and persists FileMetadata
    const validRes = await cseStudentAgent
      .post('/api/v1/users/me/avatar')
      .attach('avatar', VALID_PNG_BUFFER, {
        filename: 'avatar.png',
        contentType: 'image/png',
      });
    expect(validRes.status).toBe(200);
    const avatarUrl = validRes.body.data.user.avatarUrl;
    expect(avatarUrl).toMatch(/^\/api\/v1\/files\/avatars\/.+\.png$/);

    const fileMeta = await prisma.fileMetadata.findFirst({
      where: { uploaderId: cseStudentId },
      orderBy: { createdAt: 'desc' },
    });
    expect(fileMeta).toBeTruthy();
    createdFileKeys.push(fileMeta.storageKey);

    const fetchRes = await request(app).get(avatarUrl);
    expect(fetchRes.status).toBe(200);
    expect(fetchRes.headers['content-type']).toContain('image/png');
    expect(fetchRes.headers['x-content-type-options']).toBe('nosniff');
  });

  it('enforces department scope and role privacy on GET /api/v1/users/students', async () => {
    // Student cannot query directory
    const studentTry = await cseStudentAgent.get('/api/v1/users/students');
    expect(studentTry.status).toBe(403);

    // CSE Faculty sees CSE student, does NOT see ECE student
    const facultyList = await cseFacultyAgent.get('/api/v1/users/students');
    expect(facultyList.status).toBe(200);
    const ids = facultyList.body.data.items.map((item) => item.userId);
    expect(ids).toContain(cseStudentId);
    expect(ids).not.toContain(eceStudentId);

    // CSE Faculty requesting ECE department explicitly is forbidden
    const crossDeptTry = await cseFacultyAgent.get(
      `/api/v1/users/students?departmentId=${eceDept.id}`
    );
    expect(crossDeptTry.status).toBe(403);

    // Super Admin sees all departments
    const adminList = await superAdminAgent.get('/api/v1/users/students');
    expect(adminList.status).toBe(200);
    const adminIds = adminList.body.data.items.map((item) => item.userId);
    expect(adminIds).toContain(cseStudentId);
    expect(adminIds).toContain(eceStudentId);
  });

  it('allows SUPER_ADMIN to manage departments while restricting non-admin mutations', async () => {
    const code = `BIO_${RUN_TAG.slice(-6)}`;
    const forbiddenCreate = await cseStudentAgent
      .post('/api/v1/departments')
      .send({ name: 'Biotech Test', code });
    expect(forbiddenCreate.status).toBe(403);

    const createRes = await superAdminAgent
      .post('/api/v1/departments')
      .send({ name: `Biotechnology ${RUN_TAG}`, code });
    expect(createRes.status).toBe(201);
    const createdDept = createRes.body.data.department;
    createdDeptIds.push(createdDept.id);
    expect(createdDept.code).toBe(code.toUpperCase());

    const deactivateRes = await superAdminAgent
      .patch(`/api/v1/departments/${createdDept.id}`)
      .send({ isActive: false });
    expect(deactivateRes.status).toBe(200);
    expect(deactivateRes.body.data.department.isActive).toBe(false);

    // Inactive department excluded from default public list, visible with includeInactive=true to admin
    const publicList = await request(app).get('/api/v1/departments');
    expect(publicList.body.data.items.some((d) => d.id === createdDept.id)).toBe(false);

    const adminList = await superAdminAgent.get('/api/v1/departments?includeInactive=true');
    expect(adminList.status).toBe(200);
    expect(adminList.body.data.items.some((d) => d.id === createdDept.id)).toBe(true);
  });
});
