import 'dotenv/config';
import express from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { authenticate, requireActiveAccount, requirePermission } from '../src/middleware/auth.js';
import * as authService from '../src/modules/auth/auth.service.js';

const RUN_TAG = `phase4_${Date.now()}`;

function extractCookieValue(setCookieHeaders, cookieName) {
  if (!setCookieHeaders) return null;
  const match = setCookieHeaders.find((line) => line.startsWith(`${cookieName}=`));
  if (!match) return null;
  return match.split(';')[0].slice(cookieName.length + 1);
}

describe('Phase 4 Authentication, Verification, RBAC & Scope Security', () => {
  const createdUserIds = [];
  const createdClubIds = [];
  let cseDept;
  let eceDept;
  let clubA;
  let clubB;
  let superAdminUser;
  let superAdminAgent;

  const app = createApp({
    verifyGoogleIdToken: async (idToken) => {
      if (idToken === 'valid-google-token') {
        return {
          sub: `google-sub-${RUN_TAG}`,
          email: `${RUN_TAG}_google@campus.edu`,
          email_verified: true,
          name: 'Google Verified Student',
          picture: 'https://example.com/avatar.png',
        };
      }
      if (idToken === 'unverified-email-token') {
        return {
          sub: `google-unverified-${RUN_TAG}`,
          email: `${RUN_TAG}_unverified@campus.edu`,
          email_verified: false,
          name: 'Unverified User',
        };
      }
      throw new Error('Invalid Google ID token');
    },
  });

  beforeAll(async () => {
    cseDept = await prisma.department.findUniqueOrThrow({ where: { code: 'CSE' } });
    eceDept = await prisma.department.findUniqueOrThrow({ where: { code: 'ECE' } });

    clubA = await prisma.club.create({
      data: {
        name: `Robotics Club ${RUN_TAG}`,
        slug: `robotics-${RUN_TAG}`,
        description: 'Robotics test club A',
        category: 'Technical',
        departmentId: cseDept.id,
        status: 'ACTIVE',
      },
    });
    clubB = await prisma.club.create({
      data: {
        name: `Literary Club ${RUN_TAG}`,
        slug: `literary-${RUN_TAG}`,
        description: 'Literary test club B',
        category: 'Cultural',
        departmentId: eceDept.id,
        status: 'ACTIVE',
      },
    });
    createdClubIds.push(clubA.id, clubB.id);

    const adminReg = await authService.registerWithPassword({
      name: 'Super Admin Test',
      email: `${RUN_TAG}_superadmin@campus.edu`,
      password: 'StrongPassword#123',
    });
    createdUserIds.push(adminReg.user.id);

    const superRole = await prisma.role.findUniqueOrThrow({ where: { name: 'SUPER_ADMIN' } });
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: adminReg.user.id },
        data: { accountStatus: 'ACTIVE', emailVerified: true },
      });
      await tx.userRole.deleteMany({ where: { userId: adminReg.user.id } });
      await tx.userRole.create({
        data: { userId: adminReg.user.id, roleId: superRole.id },
      });
    });

    superAdminUser = adminReg.user;
    superAdminAgent = request.agent(app);
    const loginRes = await superAdminAgent
      .post('/api/v1/auth/login')
      .send({ email: superAdminUser.email, password: 'StrongPassword#123' });
    expect(loginRes.status).toBe(200);
  });

  afterAll(async () => {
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
    if (createdClubIds.length > 0) {
      await prisma.club.deleteMany({ where: { id: { in: createdClubIds } } });
    }
    await prisma.$disconnect();
  });

  it('registers a student as PENDING_VERIFICATION, blocks protected admin routes, and never leaks passwordHash', async () => {
    const agent = request.agent(app);
    const regRes = await agent.post('/api/v1/auth/register').send({
      name: 'Pending Student',
      email: `${RUN_TAG}_pending@campus.edu`,
      password: 'StudentPassword#123',
    });

    expect(regRes.status).toBe(201);
    const user = regRes.body.data.user;
    createdUserIds.push(user.id);

    expect(user.accountStatus).toBe('PENDING_VERIFICATION');
    expect(user.roles).toEqual(['STUDENT']);
    expect(user.passwordHash).toBeUndefined();
    expect(regRes.headers['set-cookie'].some((c) => c.includes('HttpOnly'))).toBe(true);

    // Pending account can read /auth/me
    const meRes = await agent.get('/api/v1/auth/me');
    expect(meRes.status).toBe(200);

    // Pending account can submit onboarding
    const onboardRes = await agent.post('/api/v1/users/me/onboarding').send({
      profileType: 'STUDENT',
      departmentId: cseDept.id,
      studentIdentifier: `CSE_${RUN_TAG}_1`,
      academicYear: 2,
      programme: 'B.Tech CSE',
      interests: ['AI'],
      skills: ['Node.js'],
    });
    expect(onboardRes.status).toBe(200);
    expect(onboardRes.body.data.user.hasCompletedOnboarding).toBe(true);

    // Pending account cannot access active-only user admin endpoints
    const usersRes = await agent.get('/api/v1/users');
    expect(usersRes.status).toBe(403);
    expect(usersRes.body.error.code).toBe('ACCOUNT_PENDING_VERIFICATION');
  });

  it('prevents account enumeration on login and rejects mismatched Origin CSRF attempts', async () => {
    const badPasswordRes = await request(app).post('/api/v1/auth/login').send({
      email: superAdminUser.email,
      password: 'WrongPassword!',
    });
    const unknownEmailRes = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: `missing_${RUN_TAG}@campus.edu`,
        password: 'WrongPassword!',
      });

    expect(badPasswordRes.status).toBe(401);
    expect(unknownEmailRes.status).toBe(401);
    expect(badPasswordRes.body.error.message).toBe(unknownEmailRes.body.error.message);

    const csrfRes = await request(app)
      .post('/api/v1/auth/login')
      .set('Origin', 'https://attacker.example.com')
      .send({ email: superAdminUser.email, password: 'StrongPassword#123' });
    expect(csrfRes.status).toBe(403);
    expect(csrfRes.body.error.code).toBe('CSRF_ORIGIN_MISMATCH');
  });

  it('validates Google ID tokens server-side and rejects unverified emails', async () => {
    const rejected = await request(app)
      .post('/api/v1/auth/google')
      .send({ idToken: 'unverified-email-token' });
    expect(rejected.status).toBe(401);
    expect(rejected.body.error.code).toBe('UNVERIFIED_GOOGLE_EMAIL');

    const accepted = await request(app)
      .post('/api/v1/auth/google')
      .send({ idToken: 'valid-google-token', email: 'spoofed-admin@campus.edu' });

    expect(accepted.status).toBe(200);
    createdUserIds.push(accepted.body.data.user.id);
    expect(accepted.body.data.user.email).toBe(`${RUN_TAG}_google@campus.edu`);
    expect(accepted.body.data.user.emailVerified).toBe(true);
  });

  it('rotates refresh tokens and revokes all user sessions if a revoked refresh token is reused', async () => {
    const agent = request.agent(app);
    const regRes = await agent.post('/api/v1/auth/register').send({
      name: 'Refresh Test Student',
      email: `${RUN_TAG}_refresh@campus.edu`,
      password: 'RefreshPassword#123',
    });
    expect(regRes.status).toBe(201);
    const userId = regRes.body.data.user.id;
    createdUserIds.push(userId);

    const oldRefreshToken = extractCookieValue(regRes.headers['set-cookie'], 'campusos_refresh');
    expect(oldRefreshToken).toBeTruthy();

    // First refresh succeeds and rotates token
    const refreshRes = await agent.post('/api/v1/auth/refresh');
    expect(refreshRes.status).toBe(200);

    // Replaying the old revoked refresh token must fail and revoke all active sessions
    const reuseRes = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', [`campusos_refresh=${oldRefreshToken}`]);
    expect(reuseRes.status).toBe(401);
    expect(reuseRes.body.error.code).toBe('TOKEN_REUSE_DETECTED');

    const remainingActive = await prisma.refreshToken.count({
      where: { userId, revokedAt: null },
    });
    expect(remainingActive).toBe(0);

    // Logout clears cookies cleanly
    const logoutRes = await agent.post('/api/v1/auth/logout');
    expect(logoutRes.status).toBe(200);
  });

  it('prevents role escalation by students and enforces cross-department and cross-club scope boundaries', async () => {
    // 1. Create CSE student, ECE student, CSE Dept Admin, and Club A Coordinator
    const cseStudentAgent = request.agent(app);
    const cseReg = await cseStudentAgent.post('/api/v1/auth/register').send({
      name: 'CSE Student',
      email: `${RUN_TAG}_cse_student@campus.edu`,
      password: 'Password#1234',
    });
    const cseStudentId = cseReg.body.data.user.id;
    createdUserIds.push(cseStudentId);
    await cseStudentAgent.post('/api/v1/users/me/onboarding').send({
      profileType: 'STUDENT',
      departmentId: cseDept.id,
      studentIdentifier: `CSE_${RUN_TAG}_2`,
      academicYear: 3,
      programme: 'B.Tech CSE',
    });

    const eceStudentAgent = request.agent(app);
    const eceReg = await eceStudentAgent.post('/api/v1/auth/register').send({
      name: 'ECE Student',
      email: `${RUN_TAG}_ece_student@campus.edu`,
      password: 'Password#1234',
    });
    const eceStudentId = eceReg.body.data.user.id;
    createdUserIds.push(eceStudentId);
    await eceStudentAgent.post('/api/v1/users/me/onboarding').send({
      profileType: 'STUDENT',
      departmentId: eceDept.id,
      studentIdentifier: `ECE_${RUN_TAG}_1`,
      academicYear: 1,
      programme: 'B.Tech ECE',
    });

    const cseAdminAgent = request.agent(app);
    const cseAdminReg = await cseAdminAgent.post('/api/v1/auth/register').send({
      name: 'CSE Dept Admin',
      email: `${RUN_TAG}_cse_admin@campus.edu`,
      password: 'Password#1234',
    });
    const cseAdminId = cseAdminReg.body.data.user.id;
    createdUserIds.push(cseAdminId);
    await cseAdminAgent.post('/api/v1/users/me/onboarding').send({
      profileType: 'FACULTY',
      departmentId: cseDept.id,
      employeeIdentifier: `EMP_${RUN_TAG}_1`,
      designation: 'Associate Professor',
    });

    const coordAgent = request.agent(app);
    const coordReg = await coordAgent.post('/api/v1/auth/register').send({
      name: 'Club A Coordinator',
      email: `${RUN_TAG}_coord_a@campus.edu`,
      password: 'Password#1234',
    });
    const coordId = coordReg.body.data.user.id;
    createdUserIds.push(coordId);

    // Activate CSE student first so we test active student role escalation
    const activateCse = await superAdminAgent
      .patch(`/api/v1/users/${cseStudentId}/status`)
      .send({ accountStatus: 'ACTIVE', reason: 'Verified via roster' });
    expect(activateCse.status).toBe(200);

    // Student cannot escalate own or others' roles or approve accounts
    const escalateRes = await cseStudentAgent
      .put(`/api/v1/users/${cseStudentId}/roles`)
      .send({ roles: [{ roleName: 'SUPER_ADMIN' }] });
    expect(escalateRes.status).toBe(403);

    const approveAttempt = await cseStudentAgent
      .patch(`/api/v1/users/${eceStudentId}/status`)
      .send({ accountStatus: 'ACTIVE' });
    expect(approveAttempt.status).toBe(403);

    // Super Admin activates & assigns scoped roles to CSE Dept Admin and Club A Coordinator
    await superAdminAgent
      .patch(`/api/v1/users/${cseAdminId}/status`)
      .send({ accountStatus: 'ACTIVE' });
    const assignDeptRes = await superAdminAgent
      .put(`/api/v1/users/${cseAdminId}/roles`)
      .send({ roles: [{ roleName: 'DEPARTMENT_ADMIN', departmentId: cseDept.id }] });
    expect(assignDeptRes.status).toBe(200);

    await superAdminAgent
      .patch(`/api/v1/users/${coordId}/status`)
      .send({ accountStatus: 'ACTIVE' });
    const assignClubRes = await superAdminAgent
      .put(`/api/v1/users/${coordId}/roles`)
      .send({ roles: [{ roleName: 'CLUB_COORDINATOR', clubId: clubA.id }] });
    expect(assignClubRes.status).toBe(200);

    // CSE Dept Admin CAN view CSE users, CANNOT query ECE users or modify ECE student status
    const cseListRes = await cseAdminAgent.get(`/api/v1/users?departmentId=${cseDept.id}`);
    expect(cseListRes.status).toBe(200);

    const eceListRes = await cseAdminAgent.get(`/api/v1/users?departmentId=${eceDept.id}`);
    expect(eceListRes.status).toBe(403);

    const crossDeptStatusRes = await cseAdminAgent
      .patch(`/api/v1/users/${eceStudentId}/status`)
      .send({ accountStatus: 'ACTIVE' });
    expect(crossDeptStatusRes.status).toBe(403);

    // Verify club-scoped middleware blocks coordinator from managing Club B while allowing Club A
    const harnessApp = express();
    const cookieParser = (await import('cookie-parser')).default;
    harnessApp.use(cookieParser());
    harnessApp.patch(
      '/api/v1/clubs/:clubId/manage',
      authenticate,
      requireActiveAccount,
      requirePermission('CLUB_MANAGE_ASSIGNED', (req) => ({ clubId: req.params.clubId })),
      (_req, res) => res.json({ success: true })
    );
    harnessApp.use((err, _req, res, _next) =>
      res.status(err.statusCode || 500).json({ success: false, error: { code: err.code } })
    );

    const coordLogin = await coordAgent
      .post('/api/v1/auth/login')
      .send({ email: `${RUN_TAG}_coord_a@campus.edu`, password: 'Password#1234' });
    const coordAccessCookie = extractCookieValue(
      coordLogin.headers['set-cookie'],
      'campusos_access'
    );

    const allowedClubRes = await request(harnessApp)
      .patch(`/api/v1/clubs/${clubA.id}/manage`)
      .set('Cookie', [`campusos_access=${coordAccessCookie}`]);
    expect(allowedClubRes.status).toBe(200);

    const deniedClubRes = await request(harnessApp)
      .patch(`/api/v1/clubs/${clubB.id}/manage`)
      .set('Cookie', [`campusos_access=${coordAccessCookie}`]);
    expect(deniedClubRes.status).toBe(403);

    // Super Admin disabling an account revokes tokens and blocks further access
    const disableRes = await superAdminAgent
      .patch(`/api/v1/users/${cseStudentId}/status`)
      .send({ accountStatus: 'DISABLED', reason: 'Graduated' });
    expect(disableRes.status).toBe(200);

    const disabledMeRes = await cseStudentAgent.get('/api/v1/auth/me');
    expect(disabledMeRes.status).toBe(403);
    expect(disabledMeRes.body.error.code).toBe('ACCOUNT_DISABLED');

    // AuditLog entries recorded for sensitive actions
    const auditEntries = await prisma.auditLog.findMany({
      where: { targetId: cseAdminId, action: 'USER_ROLES_UPDATED' },
    });
    expect(auditEntries.length).toBeGreaterThanOrEqual(1);
  });

  it('supports single-use password reset tokens and invalidates prior sessions', async () => {
    const email = `${RUN_TAG}_pwreset@campus.edu`;
    const reg = await authService.registerWithPassword({
      name: 'Reset Test User',
      email,
      password: 'OldPassword#123',
    });
    createdUserIds.push(reg.user.id);

    let capturedToken = null;
    await authService.requestPasswordReset({ email }, ({ resetToken }) => {
      capturedToken = resetToken;
    });
    expect(capturedToken).toBeTruthy();

    const resetRes = await request(app).post('/api/v1/auth/reset-password').send({
      email,
      token: capturedToken,
      newPassword: 'NewStrongPassword#456',
    });
    expect(resetRes.status).toBe(200);

    // Reusing the same reset token after password change must fail
    const reuseResetRes = await request(app).post('/api/v1/auth/reset-password').send({
      email,
      token: capturedToken,
      newPassword: 'AnotherPassword#789',
    });
    expect(reuseResetRes.status).toBe(400);

    // Logging in with new password succeeds
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: 'NewStrongPassword#456' });
    expect(loginRes.status).toBe(200);
  });
});
