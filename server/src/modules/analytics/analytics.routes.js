import { Router } from 'express';
import { authenticate, requireActiveAccount } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import * as analyticsController from './analytics.controller.js';
import { analyticsQuerySchema, auditLogQuerySchema } from './analytics.validation.js';

const router = Router();

router.use(authenticate, requireActiveAccount);

router.get(
  '/analytics/overview',
  validateRequest({ query: analyticsQuerySchema }),
  analyticsController.overview
);
router.get(
  '/reports/events',
  validateRequest({ query: analyticsQuerySchema }),
  analyticsController.eventsReport
);
router.get(
  '/reports/complaints',
  validateRequest({ query: analyticsQuerySchema }),
  analyticsController.complaintsReport
);
router.get(
  '/audit-logs',
  validateRequest({ query: auditLogQuerySchema }),
  analyticsController.auditLogs
);
router.get('/settings', analyticsController.settings);

export default router;
