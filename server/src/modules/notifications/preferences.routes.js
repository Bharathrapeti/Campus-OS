import { Router } from 'express';
import { authenticate, requireActiveAccount } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import * as notificationsController from './notifications.controller.js';
import { updateNotificationPreferencesSchema } from './notifications.validation.js';

const router = Router();

router.use(authenticate, requireActiveAccount);

router.get('/', notificationsController.getPreferences);
router.patch(
  '/',
  validateRequest({ body: updateNotificationPreferencesSchema }),
  notificationsController.updatePreferences
);

export default router;
