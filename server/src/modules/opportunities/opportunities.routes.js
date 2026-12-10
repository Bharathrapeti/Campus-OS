import { Router } from 'express';
import { authenticate, requireActiveAccount, requirePermission } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import * as opportunitiesController from './opportunities.controller.js';
import {
  createOpportunitySchema,
  listOpportunitiesQuerySchema,
  updateOpportunitySchema,
  upsertApplicationSchema,
} from './opportunities.validation.js';

const router = Router();

router.use(authenticate, requireActiveAccount);

router.get(
  '/',
  requirePermission('OPPORTUNITY_READ'),
  validateRequest({ query: listOpportunitiesQuerySchema }),
  opportunitiesController.list
);
router.get('/:id', requirePermission('OPPORTUNITY_READ'), opportunitiesController.getById);

router.post(
  '/',
  requirePermission('OPPORTUNITY_PUBLISH'),
  validateRequest({ body: createOpportunitySchema }),
  opportunitiesController.create
);
router.patch(
  '/:id',
  requirePermission('OPPORTUNITY_PUBLISH'),
  validateRequest({ body: updateOpportunitySchema }),
  opportunitiesController.update
);
router.post(
  '/:id/submit',
  requirePermission('OPPORTUNITY_PUBLISH'),
  opportunitiesController.submit
);

router.post(
  '/:id/approve',
  requirePermission('OPPORTUNITY_APPROVE'),
  opportunitiesController.approve
);
router.post(
  '/:id/reject',
  requirePermission('OPPORTUNITY_APPROVE'),
  opportunitiesController.reject
);

router.post(
  '/:id/bookmark',
  requirePermission('OPPORTUNITY_READ'),
  opportunitiesController.toggleBookmark
);
router.post(
  '/:id/applications',
  requirePermission('OPPORTUNITY_READ'),
  validateRequest({ body: upsertApplicationSchema }),
  opportunitiesController.upsertApplication
);
router.patch(
  '/:id/applications/me',
  requirePermission('OPPORTUNITY_READ'),
  validateRequest({ body: upsertApplicationSchema }),
  opportunitiesController.upsertApplication
);

export default router;
