import { Router } from 'express';
import multer from 'multer';
import { AppError } from '../../errors/AppError.js';
import { authenticate, requireActiveAccount, requirePermission } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { MAX_ATTACHMENT_BYTES } from '../../utils/storage.js';
import * as announcementsController from './announcements.controller.js';
import {
  approveAnnouncementSchema,
  createAnnouncementSchema,
  listAnnouncementsQuerySchema,
  rejectAnnouncementSchema,
  updateAnnouncementSchema,
} from './announcements.validation.js';

const router = Router();

const attachmentUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_ATTACHMENT_BYTES, files: 1 },
});

function handleAttachmentUpload(req, res, next) {
  attachmentUpload.single('attachment')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      return next(
        new AppError('Attachment exceeds maximum 5 MB limit', {
          statusCode: 400,
          code: 'FILE_TOO_LARGE',
        })
      );
    }
    return next(
      new AppError(err.message || 'Invalid attachment upload', {
        statusCode: 400,
        code: 'UPLOAD_ERROR',
      })
    );
  });
}

router.use(authenticate, requireActiveAccount);

router.get(
  '/',
  requirePermission('ANNOUNCEMENT_READ'),
  validateRequest({ query: listAnnouncementsQuerySchema }),
  announcementsController.list
);
router.get('/:id', requirePermission('ANNOUNCEMENT_READ'), announcementsController.getById);

router.post(
  '/',
  requirePermission('ANNOUNCEMENT_CREATE'),
  validateRequest({ body: createAnnouncementSchema }),
  announcementsController.create
);
router.patch(
  '/:id',
  requirePermission('ANNOUNCEMENT_CREATE'),
  validateRequest({ body: updateAnnouncementSchema }),
  announcementsController.update
);
router.post(
  '/:id/submit',
  requirePermission('ANNOUNCEMENT_CREATE'),
  announcementsController.submit
);
router.post(
  '/:id/attachments',
  requirePermission('ANNOUNCEMENT_CREATE'),
  handleAttachmentUpload,
  announcementsController.attachFile
);

router.post(
  '/:id/approve',
  requirePermission('ANNOUNCEMENT_APPROVE'),
  validateRequest({ body: approveAnnouncementSchema }),
  announcementsController.approve
);
router.post(
  '/:id/reject',
  requirePermission('ANNOUNCEMENT_APPROVE'),
  validateRequest({ body: rejectAnnouncementSchema }),
  announcementsController.reject
);
router.post('/:id/publish', announcementsController.publish);
router.post('/:id/archive', announcementsController.archive);

export default router;
