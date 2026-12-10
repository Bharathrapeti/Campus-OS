import { Router } from 'express';
import multer from 'multer';
import { AppError } from '../../errors/AppError.js';
import { authenticate, requireActiveAccount, requirePermission } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { MAX_IMAGE_BYTES } from '../../utils/storage.js';
import * as lostFoundController from './lostFound.controller.js';
import {
  claimDecisionSchema,
  createClaimSchema,
  createLostFoundSchema,
  listLostFoundQuerySchema,
  moderateItemSchema,
} from './lostFound.validation.js';

const router = Router();

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1 },
});

function handleImageUpload(req, res, next) {
  imageUpload.single('image')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      return next(
        new AppError('Image exceeds maximum 2 MB limit', {
          statusCode: 400,
          code: 'FILE_TOO_LARGE',
        })
      );
    }
    return next(
      new AppError(err.message || 'Invalid image upload', {
        statusCode: 400,
        code: 'UPLOAD_ERROR',
      })
    );
  });
}

router.use(authenticate, requireActiveAccount);

router.get('/', validateRequest({ query: listLostFoundQuerySchema }), lostFoundController.list);
router.get('/:id', lostFoundController.getById);
router.get('/:id/matches', lostFoundController.matches);

router.post(
  '/',
  requirePermission('LOST_FOUND_CREATE'),
  validateRequest({ body: createLostFoundSchema }),
  lostFoundController.create
);
router.post(
  '/:id/image',
  requirePermission('LOST_FOUND_CREATE'),
  handleImageUpload,
  lostFoundController.uploadImage
);

router.post(
  '/:id/claims',
  validateRequest({ body: createClaimSchema }),
  lostFoundController.createClaim
);
router.post(
  '/:id/claims/:claimId/decision',
  validateRequest({ body: claimDecisionSchema }),
  lostFoundController.decideClaim
);
router.post('/:id/resolve', lostFoundController.resolve);

router.patch(
  '/:id/moderate',
  requirePermission('LOST_FOUND_MODERATE'),
  validateRequest({ body: moderateItemSchema }),
  lostFoundController.moderate
);

export default router;
