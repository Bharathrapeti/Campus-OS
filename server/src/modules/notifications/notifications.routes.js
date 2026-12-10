import { Router } from 'express';
import { authenticate, requireActiveAccount } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import * as notificationsController from './notifications.controller.js';
import { listNotificationsQuerySchema } from './notifications.validation.js';

const router = Router();

router.use(authenticate, requireActiveAccount);

router.get(
  '/',
  validateRequest({ query: listNotificationsQuerySchema }),
  notificationsController.list
);
router.patch('/:id/read', notificationsController.markRead);
router.post('/read-all', notificationsController.markAllRead);

export default router;
