import { AppError } from '../../errors/AppError.js';
import { sendSuccess } from '../../shared/response.js';
import * as usersService from './users.service.js';

export async function getMe(req, res, next) {
  try {
    const user = await usersService.getOwnUserProfile(req.auth.userId);
    sendSuccess(res, { user });
  } catch (err) {
    next(err);
  }
}

export async function updateMe(req, res, next) {
  try {
    const user = await usersService.updateOwnProfile(req.auth.userId, req.body);
    sendSuccess(res, { user });
  } catch (err) {
    next(err);
  }
}

export async function uploadMyAvatar(req, res, next) {
  try {
    if (!req.file) {
      throw new AppError('Please attach an image file under the "avatar" field', {
        statusCode: 400,
        code: 'FILE_REQUIRED',
      });
    }

    const user = await usersService.updateOwnAvatar(req.auth.userId, req.file, {
      ipAddress: req.ip || null,
    });
    sendSuccess(res, { user });
  } catch (err) {
    next(err);
  }
}

export async function completeOnboarding(req, res, next) {
  try {
    const user = await usersService.submitOnboarding(req.auth.userId, req.body);
    sendSuccess(res, { user });
  } catch (err) {
    next(err);
  }
}

export async function listUsers(req, res, next) {
  try {
    const result = await usersService.listUsers(req.auth, req.query);
    sendSuccess(res, { items: result.items }, { meta: result.meta });
  } catch (err) {
    next(err);
  }
}

export async function listStudents(req, res, next) {
  try {
    const result = await usersService.listAuthorizedStudents(req.auth, req.query);
    sendSuccess(res, { items: result.items }, { meta: result.meta });
  } catch (err) {
    next(err);
  }
}

export async function updateStatus(req, res, next) {
  try {
    const user = await usersService.updateUserStatus(req.auth, req.params.id, req.body, {
      ipAddress: req.ip || null,
    });
    sendSuccess(res, { user });
  } catch (err) {
    next(err);
  }
}

export async function updateRoles(req, res, next) {
  try {
    const user = await usersService.updateUserRoles(req.auth, req.params.id, req.body, {
      ipAddress: req.ip || null,
    });
    sendSuccess(res, { user });
  } catch (err) {
    next(err);
  }
}
