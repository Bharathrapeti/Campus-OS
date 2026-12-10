import { Router } from 'express';
import { authenticate, requireActiveAccount, requirePermission } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import * as clubsController from './clubs.controller.js';
import {
  applicationDecisionSchema,
  assignCoordinatorSchema,
  createClubSchema,
  createPositionSchema,
  listClubsQuerySchema,
  updateClubSchema,
  updateMemberSchema,
} from './clubs.validation.js';

const router = Router();

router.use(authenticate, requireActiveAccount);

const requireClubManager = requirePermission('CLUB_MANAGE_ASSIGNED', (req) => ({
  clubId: req.params.id,
}));

router.get('/', validateRequest({ query: listClubsQuerySchema }), clubsController.list);
router.get('/:id', clubsController.getById);

router.post('/', validateRequest({ body: createClubSchema }), clubsController.create);
router.post('/:id/approve', requirePermission('CLUB_APPROVE'), clubsController.approve);
router.patch(
  '/:id',
  requireClubManager,
  validateRequest({ body: updateClubSchema }),
  clubsController.update
);

router.post(
  '/:id/coordinators',
  requirePermission('CLUB_APPROVE'),
  validateRequest({ body: assignCoordinatorSchema }),
  clubsController.assignCoordinator
);

router.post(
  '/:id/positions',
  requireClubManager,
  validateRequest({ body: createPositionSchema }),
  clubsController.createPosition
);

router.post('/:id/applications', clubsController.apply);
router.get('/:id/applications', requireClubManager, clubsController.listApplications);
router.post(
  '/:id/applications/:applicationId/decision',
  requireClubManager,
  validateRequest({ body: applicationDecisionSchema }),
  clubsController.decideApplication
);

router.get('/:id/members', clubsController.listMembers);
router.patch(
  '/:id/members/:membershipId',
  requireClubManager,
  validateRequest({ body: updateMemberSchema }),
  clubsController.updateMember
);

export default router;
