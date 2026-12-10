import { Router } from 'express';
import { authenticate, requireActiveAccount, requirePermission } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import * as achievementsController from './achievements.controller.js';
import { issueAchievementSchema, updateVisibilitySchema } from './achievements.validation.js';

const router = Router();

router.use(authenticate, requireActiveAccount);

router.get('/me', achievementsController.getMyPortfolio);
router.get('/portfolio/:userId', achievementsController.getPublicPortfolio);
router.patch(
  '/:id/visibility',
  validateRequest({ body: updateVisibilitySchema }),
  achievementsController.updateVisibility
);
router.post(
  '/',
  requirePermission('ACHIEVEMENT_ISSUE'),
  validateRequest({ body: issueAchievementSchema }),
  achievementsController.issue
);

export default router;
