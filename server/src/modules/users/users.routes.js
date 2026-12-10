import { Router } from 'express';
import multer from 'multer';
import { AppError } from '../../errors/AppError.js';
import { authenticate, requireActiveAccount, requirePermission } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { MAX_IMAGE_BYTES } from '../../utils/storage.js';
import * as usersController from './users.controller.js';
import {
  listStudentsQuerySchema,
  listUsersQuerySchema,
  onboardingSchema,
  updateOwnProfileSchema,
  updateUserRolesSchema,
  updateUserStatusSchema,
} from './users.validation.js';

const router = Router();

const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1 },
});

function handleAvatarUpload(req, res, next) {
  avatarUpload.single('avatar')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      return next(
        new AppError('Image file exceeds maximum 2 MB limit', {
          statusCode: 400,
          code: 'FILE_TOO_LARGE',
        })
      );
    }
    return next(
      new AppError(err.message || 'Invalid file upload request', {
        statusCode: 400,
        code: 'UPLOAD_ERROR',
      })
    );
  });
}

router.use(authenticate);

router.get('/me', usersController.getMe);
router.patch(
  '/me',
  requirePermission('PROFILE_UPDATE_SELF'),
  validateRequest({ body: updateOwnProfileSchema }),
  usersController.updateMe
);
router.post(
  '/me/avatar',
  requirePermission('PROFILE_UPDATE_SELF'),
  handleAvatarUpload,
  usersController.uploadMyAvatar
);
router.post(
  '/me/onboarding',
  validateRequest({ body: onboardingSchema }),
  usersController.completeOnboarding
);

router.get(
  '/students',
  requireActiveAccount,
  validateRequest({ query: listStudentsQuerySchema }),
  usersController.listStudents
);

router.get(
  '/',
  requireActiveAccount,
  validateRequest({ query: listUsersQuerySchema }),
  usersController.listUsers
);

router.patch(
  '/:id/status',
  requireActiveAccount,
  validateRequest({ body: updateUserStatusSchema }),
  usersController.updateStatus
);

router.put(
  '/:id/roles',
  requireActiveAccount,
  requirePermission('USER_ADMIN'),
  validateRequest({ body: updateUserRolesSchema }),
  usersController.updateRoles
);

export default router;
