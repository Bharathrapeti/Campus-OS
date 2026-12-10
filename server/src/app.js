import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { prisma } from './config/prisma.js';
import { verifyOriginCsrf } from './middleware/csrf.js';
import { errorHandler } from './middleware/errorHandler.js';
import { notFoundHandler } from './middleware/notFound.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import achievementsRouter from './modules/achievements/achievements.routes.js';
import analyticsRouter from './modules/analytics/analytics.routes.js';
import announcementsRouter from './modules/announcements/announcements.routes.js';
import clubsRouter from './modules/clubs/clubs.routes.js';
import complaintsRouter from './modules/complaints/complaints.routes.js';
import departmentsRouter from './modules/departments/departments.routes.js';
import eventsRouter from './modules/events/events.routes.js';
import filesRouter from './modules/files/files.routes.js';
import lostFoundRouter from './modules/lost-found/lostFound.routes.js';
import notificationsRouter from './modules/notifications/notifications.routes.js';
import notificationPreferencesRouter from './modules/notifications/preferences.routes.js';
import opportunitiesRouter from './modules/opportunities/opportunities.routes.js';
import usersRouter from './modules/users/users.routes.js';
import { sendSuccess } from './shared/response.js';

export function createApp({ verifyGoogleIdToken } = {}) {
  const app = express();

  if (env.TRUST_PROXY > 0) {
    app.set('trust proxy', env.TRUST_PROXY);
  }

  app.use(helmet());
  app.use(
    cors({
      origin: env.CLIENT_ORIGIN,
      credentials: true,
    })
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));
  app.use(verifyOriginCsrf);

  app.get('/api/v1/health', (_req, res) => {
    sendSuccess(res, {
      status: 'ok',
      service: 'campusos-api',
      environment: env.NODE_ENV,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/v1/health/db', async (_req, res, next) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      sendSuccess(res, {
        status: 'ok',
        database: 'connected',
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  });

  app.use('/api/v1/auth', createAuthRouter({ verifyGoogleIdToken }));
  app.use('/api/v1/users', usersRouter);
  app.use('/api/v1/departments', departmentsRouter);
  app.use('/api/v1/announcements', announcementsRouter);
  app.use('/api/v1/events', eventsRouter);
  app.use('/api/v1/clubs', clubsRouter);
  app.use('/api/v1/lost-found', lostFoundRouter);
  app.use('/api/v1/complaints', complaintsRouter);
  app.use('/api/v1/opportunities', opportunitiesRouter);
  app.use('/api/v1/notifications', notificationsRouter);
  app.use('/api/v1/notification-preferences', notificationPreferencesRouter);
  app.use('/api/v1/achievements', achievementsRouter);
  app.use('/api/v1/admin', analyticsRouter);
  app.use('/api/v1/files', filesRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

const app = createApp();
export default app;
