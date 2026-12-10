import { Router } from 'express';
import multer from 'multer';
import { AppError } from '../../errors/AppError.js';
import { authenticate, requireActiveAccount, requirePermission } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { MAX_IMAGE_BYTES } from '../../utils/storage.js';
import * as eventsController from './events.controller.js';
import {
  checkInSchema,
  createEventSchema,
  issueCertificatesSchema,
  listEventsQuerySchema,
  rejectEventSchema,
  updateEventSchema,
} from './events.validation.js';

const router = Router();

const posterUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1 },
});

function handlePosterUpload(req, res, next) {
  posterUpload.single('poster')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      return next(
        new AppError('Poster image exceeds maximum 2 MB limit', {
          statusCode: 400,
          code: 'FILE_TOO_LARGE',
        })
      );
    }
    return next(
      new AppError(err.message || 'Invalid poster upload', {
        statusCode: 400,
        code: 'UPLOAD_ERROR',
      })
    );
  });
}

router.use(authenticate, requireActiveAccount);

router.get(
  '/',
  requirePermission('EVENT_READ'),
  validateRequest({ query: listEventsQuerySchema }),
  eventsController.list
);
router.get('/my/registrations', requirePermission('EVENT_READ'), eventsController.myRegistrations);
router.get('/:id', requirePermission('EVENT_READ'), eventsController.getById);

router.post(
  '/',
  requirePermission('EVENT_CREATE'),
  validateRequest({ body: createEventSchema }),
  eventsController.create
);
router.patch(
  '/:id',
  requirePermission('EVENT_CREATE'),
  validateRequest({ body: updateEventSchema }),
  eventsController.update
);
router.post(
  '/:id/poster',
  requirePermission('EVENT_CREATE'),
  handlePosterUpload,
  eventsController.uploadPoster
);
router.post('/:id/submit', requirePermission('EVENT_CREATE'), eventsController.submit);
router.post('/:id/approve', requirePermission('EVENT_APPROVE'), eventsController.approve);
router.post(
  '/:id/reject',
  requirePermission('EVENT_APPROVE'),
  validateRequest({ body: rejectEventSchema }),
  eventsController.reject
);
router.post('/:id/cancel', eventsController.cancel);

router.post('/:id/register', requirePermission('EVENT_REGISTER'), eventsController.register);
router.delete('/:id/register', requirePermission('EVENT_REGISTER'), eventsController.unregister);

router.get('/:id/registrations', eventsController.registrations);
router.post(
  '/:id/check-in',
  requirePermission('EVENT_CHECKIN'),
  validateRequest({ body: checkInSchema }),
  eventsController.checkIn
);
router.post(
  '/:id/certificates',
  requirePermission('EVENT_CERTIFICATE_ISSUE'),
  validateRequest({ body: issueCertificatesSchema }),
  eventsController.issueCertificates
);

export default router;
