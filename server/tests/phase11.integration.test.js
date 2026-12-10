import 'dotenv/config';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { deleteLocalUploadIfExists } from '../src/utils/storage.js';

const RUN_TAG = `phase11_${Date.now()}`;
const MINIMAL_PDF_BUFFER = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');

describe('Phase 11 Complaints Confidentiality, Routing, Evidence & State Transitions', () => {
  const app = createApp();
  const createdUserIds = [];
  const createdComplaintIds = [];
  const createdFileKeys = [];

  let cseDept;
  let eceDept;
  let superAdminAgent;
  let cseDeptAdminAgent;
  let eceDeptAdminAgent;
  let cseFacultyAgent;
  let studentReporterAgent;
  let otherStudentAgent;

  let cseFacultyId;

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
    eceDept = await prisma.department.findUniqueOrThrow({ where: { code: 'ECE' } });

    ({ agent: superAdminAgent } = await createVerifiedUser({
      name: 'Super Admin P11',
      email: `${RUN_TAG}_super@campus.edu`,
      roleName: 'SUPER_ADMIN',
    }));
    ({ agent: cseDeptAdminAgent } = await createVerifiedUser({
      name: 'CSE Dept Admin P11',
      email: `${RUN_TAG}_cse_admin@campus.edu`,
      roleName: 'DEPARTMENT_ADMIN',
      departmentId: cseDept.id,
    }));
    ({ agent: eceDeptAdminAgent } = await createVerifiedUser({
      name: 'ECE Dept Admin P11',
      email: `${RUN_TAG}_ece_admin@campus.edu`,
      roleName: 'DEPARTMENT_ADMIN',
      departmentId: eceDept.id,
    }));
    ({ agent: cseFacultyAgent, userId: cseFacultyId } = await createVerifiedUser({
      name: 'CSE Faculty Handler P11',
      email: `${RUN_TAG}_cse_fac@campus.edu`,
      roleName: 'FACULTY',
      departmentId: cseDept.id,
    }));
    ({ agent: studentReporterAgent } = await createVerifiedUser({
      name: 'Reporter Student P11',
      email: `${RUN_TAG}_reporter@campus.edu`,
      roleName: 'STUDENT',
    }));
    ({ agent: otherStudentAgent } = await createVerifiedUser({
      name: 'Other Student P11',
      email: `${RUN_TAG}_other@campus.edu`,
      roleName: 'STUDENT',
    }));
  }, 30000);

  afterAll(async () => {
    for (const key of createdFileKeys) {
      await deleteLocalUploadIfExists(key);
    }
    if (createdComplaintIds.length > 0) {
      await prisma.notification.deleteMany({ where: { sourceId: { in: createdComplaintIds } } });
      await prisma.auditLog.deleteMany({ where: { targetId: { in: createdComplaintIds } } });
      await prisma.complaintStatusHistory.deleteMany({
        where: { complaintId: { in: createdComplaintIds } },
      });
      await prisma.complaintComment.deleteMany({
        where: { complaintId: { in: createdComplaintIds } },
      });
      await prisma.complaintAssignment.deleteMany({
        where: { complaintId: { in: createdComplaintIds } },
      });
      await prisma.complaint.deleteMany({ where: { id: { in: createdComplaintIds } } });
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
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await prisma.$disconnect();
  });

  it('protects complaint identity, evidence, and department scope while enforcing state transitions', async () => {
    // Student submits ANONYMOUS_TO_DEPARTMENT complaint routed to CSE
    const createRes = await studentReporterAgent.post('/api/v1/complaints').send({
      category: 'Lab Safety',
      departmentId: cseDept.id,
      location: 'CSE Lab 3',
      privacyLevel: 'ANONYMOUS_TO_DEPARTMENT',
      description: 'Exposed power strip near the back workstation needs immediate inspection.',
    });
    expect(createRes.status).toBe(201);
    const complaintId = createRes.body.data.complaint.id;
    createdComplaintIds.push(complaintId);
    expect(createRes.body.data.complaint.status).toBe('SUBMITTED');

    // Attach PDF evidence
    const evidenceRes = await studentReporterAgent
      .post(`/api/v1/complaints/${complaintId}/evidence`)
      .attach('evidence', MINIMAL_PDF_BUFFER, {
        filename: 'lab-report.pdf',
        contentType: 'application/pdf',
      });
    expect(evidenceRes.status).toBe(201);

    const dbComplaint = await prisma.complaint.findUniqueOrThrow({
      where: { id: complaintId },
      include: { evidenceFile: true },
    });
    createdFileKeys.push(dbComplaint.evidenceFile.storageKey);

    // Unrelated student CANNOT read complaint or download evidence
    const peerRead = await otherStudentAgent.get(`/api/v1/complaints/${complaintId}`);
    expect(peerRead.status).toBe(404);
    const peerEvidence = await otherStudentAgent.get(`/api/v1/complaints/${complaintId}/evidence`);
    expect(peerEvidence.status).toBe(404);

    // ECE Dept Admin CANNOT read CSE complaint, query CSE queue, or download CSE evidence
    const eceRead = await eceDeptAdminAgent.get(`/api/v1/complaints/${complaintId}`);
    expect(eceRead.status).toBe(404);
    const eceQueue = await eceDeptAdminAgent.get(
      `/api/v1/complaints?scope=department&departmentId=${cseDept.id}`
    );
    expect(eceQueue.status).toBe(403);
    const eceEvidence = await eceDeptAdminAgent.get(`/api/v1/complaints/${complaintId}/evidence`);
    expect(eceEvidence.status).toBe(404);

    // CSE Dept Admin sees complaint in queue AND can download evidence, but reporter identity is ANONYMIZED
    const cseAdminDetail = await cseDeptAdminAgent.get(`/api/v1/complaints/${complaintId}`);
    expect(cseAdminDetail.status).toBe(200);
    expect(cseAdminDetail.body.data.complaint.reporter.name).toBe('Anonymous Reporter');
    expect(cseAdminDetail.body.data.complaint.reporter.email).toBeNull();

    const cseEvidence = await cseDeptAdminAgent.get(`/api/v1/complaints/${complaintId}/evidence`);
    expect(cseEvidence.status).toBe(200);

    // Super Admin CAN see real reporter identity for audit oversight
    const superDetail = await superAdminAgent.get(`/api/v1/complaints/${complaintId}`);
    expect(superDetail.status).toBe(200);
    expect(superDetail.body.data.complaint.reporter.name).toBe('Reporter Student P11');

    // CSE Dept Admin assigns complaint to CSE Faculty -> transitions SUBMITTED -> ASSIGNED
    const assignRes = await cseDeptAdminAgent
      .post(`/api/v1/complaints/${complaintId}/assign`)
      .send({ assigneeId: cseFacultyId });
    expect(assignRes.status).toBe(200);
    expect(assignRes.body.data.complaint.status).toBe('ASSIGNED');

    // Student cannot post internal staff note or directly resolve complaint
    const studentInternalAttempt = await studentReporterAgent
      .post(`/api/v1/complaints/${complaintId}/comments`)
      .send({ body: 'Trying internal note', isInternal: true });
    expect(studentInternalAttempt.status).toBe(403);

    const studentResolveAttempt = await studentReporterAgent
      .patch(`/api/v1/complaints/${complaintId}/status`)
      .send({ status: 'RESOLVED', resolutionSummary: 'Self-resolved attempt' });
    expect(studentResolveAttempt.status).toBe(403);

    // Assigned faculty posts internal staff note (hidden from student) and public comment
    await cseFacultyAgent
      .post(`/api/v1/complaints/${complaintId}/comments`)
      .send({ body: 'Internal facilities dispatch note', isInternal: true });
    await cseFacultyAgent
      .post(`/api/v1/complaints/${complaintId}/comments`)
      .send({ body: 'Electrician scheduled for today.', isInternal: false });

    const studentViewComments = await studentReporterAgent.get(`/api/v1/complaints/${complaintId}`);
    expect(studentViewComments.body.data.complaint.comments).toHaveLength(1);
    expect(studentViewComments.body.data.complaint.comments[0].body).toBe(
      'Electrician scheduled for today.'
    );

    // Invalid state transition ASSIGNED -> CLOSED is rejected
    const invalidTransition = await cseFacultyAgent
      .patch(`/api/v1/complaints/${complaintId}/status`)
      .send({ status: 'CLOSED' });
    expect(invalidTransition.status).toBe(400);
    expect(invalidTransition.body.error.code).toBe('INVALID_STATUS_TRANSITION');

    // Valid workflow: ASSIGNED -> IN_PROGRESS -> RESOLVED -> REOPENED (by student) -> RESOLVED -> CLOSED
    await cseFacultyAgent
      .patch(`/api/v1/complaints/${complaintId}/status`)
      .send({ status: 'IN_PROGRESS', note: 'Inspecting lab wiring' });
    await cseFacultyAgent
      .patch(`/api/v1/complaints/${complaintId}/status`)
      .send({ status: 'RESOLVED', resolutionSummary: 'Replaced damaged power strip.' });

    const reopenRes = await studentReporterAgent
      .patch(`/api/v1/complaints/${complaintId}/status`)
      .send({ status: 'REOPENED', note: 'Secondary outlet still loose' });
    expect(reopenRes.status).toBe(200);
    expect(reopenRes.body.data.complaint.status).toBe('REOPENED');

    await cseFacultyAgent
      .patch(`/api/v1/complaints/${complaintId}/status`)
      .send({ status: 'RESOLVED', resolutionSummary: 'Secured secondary outlet.' });

    const closeRes = await studentReporterAgent
      .patch(`/api/v1/complaints/${complaintId}/status`)
      .send({ status: 'CLOSED', note: 'Verified fixed' });
    expect(closeRes.status).toBe(200);
    expect(closeRes.body.data.complaint.status).toBe('CLOSED');
    expect(closeRes.body.data.complaint.statusHistory.length).toBeGreaterThanOrEqual(6);
  });
});
