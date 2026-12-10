import 'dotenv/config';
import http from 'node:http';
import { io as createSocketClient } from 'socket.io-client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import * as notificationsService from '../src/modules/notifications/notifications.service.js';
import { initSocketServer } from '../src/realtime/socket.js';

const RUN_TAG = `phase13_${Date.now()}`;

function extractCookie(setCookieHeaders, cookieName) {
  const match = (setCookieHeaders || []).find((c) => c.startsWith(`${cookieName}=`));
  return match ? match.split(';')[0] : null;
}

describe('Phase 13 Notifications, Preferences & Authenticated Socket.IO Isolation', () => {
  const app = createApp();
  let httpServer;
  let ioServer;
  let serverUrl;

  const createdUserIds = [];
  let userAAgent;
  let userBAgent;
  let userAId;
  let userBId;
  let userACookie;
  let userBCookie;

  async function createVerifiedUser(name, email) {
    const agent = request.agent(app);
    const reg = await agent.post('/api/v1/auth/register').send({
      name,
      email,
      password: 'Password#1234',
    });
    const userId = reg.body.data.user.id;
    createdUserIds.push(userId);

    const role = await prisma.role.findUniqueOrThrow({ where: { name: 'STUDENT' } });
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { accountStatus: 'ACTIVE', emailVerified: true },
      });
      await tx.userRole.deleteMany({ where: { userId } });
      await tx.userRole.create({ data: { userId, roleId: role.id } });
    });

    const loginRes = await agent
      .post('/api/v1/auth/login')
      .send({ email, password: 'Password#1234' });
    const accessCookie = extractCookie(loginRes.headers['set-cookie'], 'campusos_access');
    return { agent, userId, accessCookie };
  }

  beforeAll(async () => {
    ({
      agent: userAAgent,
      userId: userAId,
      accessCookie: userACookie,
    } = await createVerifiedUser('User A P13', `${RUN_TAG}_a@campus.edu`));

    ({
      agent: userBAgent,
      userId: userBId,
      accessCookie: userBCookie,
    } = await createVerifiedUser('User B P13', `${RUN_TAG}_b@campus.edu`));

    httpServer = http.createServer(app);
    ioServer = initSocketServer(httpServer);
    await new Promise((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => {
        const addr = httpServer.address();
        serverUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  }, 30000);

  afterAll(async () => {
    if (ioServer) {
      await new Promise((resolve) => ioServer.close(resolve));
    } else if (httpServer) {
      await new Promise((resolve) => httpServer.close(resolve));
    }

    if (createdUserIds.length > 0) {
      await prisma.notificationPreference.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.notification.deleteMany({ where: { recipientId: { in: createdUserIds } } });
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

  it('rejects unauthenticated sockets and delivers real-time notifications only to the target user room', async () => {
    // 1. Unauthenticated socket is rejected
    await new Promise((resolve) => {
      const unauthSocket = createSocketClient(serverUrl, {
        transports: ['websocket'],
        reconnection: false,
      });
      unauthSocket.on('connect_error', (err) => {
        expect(err.message).toBe('UNAUTHORIZED');
        unauthSocket.disconnect();
        resolve();
      });
    });

    // 2. Connect User A and User B with valid HttpOnly access cookies
    const socketA = createSocketClient(serverUrl, {
      transports: ['websocket'],
      extraHeaders: { Cookie: userACookie },
      reconnection: true,
    });
    const socketB = createSocketClient(serverUrl, {
      transports: ['websocket'],
      extraHeaders: { Cookie: userBCookie },
      reconnection: false,
    });

    await Promise.all([
      new Promise((resolve) => socketA.on('connect', resolve)),
      new Promise((resolve) => socketB.on('connect', resolve)),
    ]);

    const receivedByA = [];
    const receivedByB = [];
    socketA.on('notification:new', (payload) => receivedByA.push(payload));
    socketB.on('notification:new', (payload) => receivedByB.push(payload));

    // Create & emit notification strictly for User A
    const createdNotif = await notificationsService.createAndEmitNotification({
      recipientId: userAId,
      type: 'EVENT_REGISTRATION',
      title: `Private Alert ${RUN_TAG}`,
      body: 'Only User A should receive this socket event.',
    });

    await new Promise((resolve) => setTimeout(resolve, 200));

    expect(receivedByA).toHaveLength(1);
    expect(receivedByA[0].notification.id).toBe(createdNotif.id);
    expect(receivedByB).toHaveLength(0);

    // 3. Verify REST isolation: User B cannot read or mark User A's notification read
    const bList = await userBAgent.get('/api/v1/notifications');
    expect(bList.status).toBe(200);
    expect(bList.body.data.items.some((n) => n.id === createdNotif.id)).toBe(false);

    const bMarkRead = await userBAgent.patch(`/api/v1/notifications/${createdNotif.id}/read`);
    expect(bMarkRead.status).toBe(404);

    // User A marks own notification read and tests mark-all-read
    const aMarkRead = await userAAgent.patch(`/api/v1/notifications/${createdNotif.id}/read`);
    expect(aMarkRead.status).toBe(200);
    expect(aMarkRead.body.data.notification.isRead).toBe(true);

    // 4. Verify notification preferences suppress disabled categories
    const prefUpdate = await userBAgent
      .patch('/api/v1/notification-preferences')
      .send({ eventReminders: false });
    expect(prefUpdate.status).toBe(200);
    expect(prefUpdate.body.data.preferences.eventReminders).toBe(false);

    const suppressed = await notificationsService.createAndEmitNotification({
      recipientId: userBId,
      type: 'EVENT_REGISTRATION',
      title: 'Should be suppressed',
      body: 'User B opted out of event reminders.',
    });
    expect(suppressed).toBeNull();

    socketA.disconnect();
    socketB.disconnect();
  });
});
