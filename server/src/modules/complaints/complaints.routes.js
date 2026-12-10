import { Router } from 'express';
import multer from 'multer';
import { AppError } from '../../errors/AppError.js';
import { authenticate, requireActiveAccount, requirePermission } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { MAX_ATTACHMENT_BYTES } from '../../utils/storage.js';
import * as complaintsController from './complaints.controller.js';
import {
  addCommentSchema,
  assignComplaintSchema,
  createComplaintSchema,
  listComplaintsQuerySchema,
  updateComplaintStatusSchema,
} from './complaints.validation.js';

const router = Router();

const evidenceUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_ATTACHMENT_BYTES, files: 1 },
});

function handleEvidenceUpload(req, res, next) {
  evidenceUpload.single('evidence')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      return next(
        new AppError('Evidence file exceeds maximum 5 MB limit', {
          statusCode: 400,
          code: 'FILE_TOO_LARGE',
        })
      );
    }
    return next(
      new AppError(err.message || 'Invalid evidence upload', {
        statusCode: 400,
        code: 'UPLOAD_ERROR',
      })
    );
  });
}

router.use(authenticate, requireActiveAccount);

router.get('/', validateRequest({ query: listComplaintsQuerySchema }), complaintsController.list);
router.get('/:id', complaintsController.getById);
router.get('/:id/evidence', complaintsController.getEvidence);

router.post(
  '/',
  requirePermission('COMPLAINT_CREATE'),
  validateRequest({ body: createComplaintSchema }),
  complaintsController.create
);
router.post(
  '/:id/evidence',
  requirePermission('COMPLAINT_CREATE'),
  handleEvidenceUpload,
  complaintsController.uploadEvidence
);

router.post(
  '/:id/assign',
  validateRequest({ body: assignComplaintSchema }),
  complaintsController.assign
);
router.post(
  '/:id/comments',
  validateRequest({ body: addCommentSchema }),
  complaintsController.comment
);
router.patch(
  '/:id/status',
  validateRequest({ body: updateComplaintStatusSchema }),
  complaintsController.updateStatus
);

export default router;
