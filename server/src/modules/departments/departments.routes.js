import { Router } from 'express';
import { AppError } from '../../errors/AppError.js';
import { authenticate, requireActiveAccount, requirePermission } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { sendSuccess } from '../../shared/response.js';
import { ACCESS_COOKIE_NAME } from '../../utils/authTokens.js';
import * as departmentsService from './departments.service.js';
import { createDepartmentSchema, updateDepartmentSchema } from './departments.validation.js';

const router = Router();

router.get('/', async (req, res, next) => {
  try {
    const includeInactive = req.query.includeInactive === 'true';
    if (includeInactive) {
      if (!req.cookies?.[ACCESS_COOKIE_NAME]) {
        throw new AppError('Authentication required to view inactive departments', {
          statusCode: 401,
          code: 'UNAUTHORIZED',
        });
      }
      await new Promise((resolve, reject) => {
        authenticate(req, res, (err) => (err ? reject(err) : resolve()));
      });
      if (!req.auth.isSuperAdmin && !req.auth.roles.includes('DEPARTMENT_ADMIN')) {
        throw new AppError('Forbidden', { statusCode: 403, code: 'FORBIDDEN' });
      }
    }

    const items = await departmentsService.listDepartments({ includeInactive });
    sendSuccess(res, { items });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  authenticate,
  requireActiveAccount,
  requirePermission('USER_ADMIN'),
  validateRequest({ body: createDepartmentSchema }),
  async (req, res, next) => {
    try {
      const department = await departmentsService.createDepartment(req.auth.userId, req.body, {
        ipAddress: req.ip || null,
      });
      sendSuccess(res, { department }, { statusCode: 201 });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id',
  authenticate,
  requireActiveAccount,
  requirePermission('USER_ADMIN'),
  validateRequest({ body: updateDepartmentSchema }),
  async (req, res, next) => {
    try {
      const department = await departmentsService.updateDepartment(
        req.auth.userId,
        req.params.id,
        req.body,
        { ipAddress: req.ip || null }
      );
      sendSuccess(res, { department });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
