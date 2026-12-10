import { AppError } from '../../errors/AppError.js';
import { sendSuccess } from '../../shared/response.js';
import * as lostFoundService from './lostFound.service.js';

export async function list(req, res, next) {
  try {
    const result = await lostFoundService.listLostFoundItems(req.auth, req.query);
    sendSuccess(res, { items: result.items }, { meta: result.meta });
  } catch (err) {
    next(err);
  }
}

export async function getById(req, res, next) {
  try {
    const item = await lostFoundService.getLostFoundItemById(req.auth, req.params.id);
    sendSuccess(res, { item });
  } catch (err) {
    next(err);
  }
}

export async function create(req, res, next) {
  try {
    const item = await lostFoundService.createLostFoundItem(req.auth, req.body);
    sendSuccess(res, { item }, { statusCode: 201 });
  } catch (err) {
    next(err);
  }
}

export async function uploadImage(req, res, next) {
  try {
    if (!req.file) {
      throw new AppError('Please attach an image file under the "image" field', {
        statusCode: 400,
        code: 'FILE_REQUIRED',
      });
    }
    const item = await lostFoundService.uploadLostFoundImage(req.auth, req.params.id, req.file);
    sendSuccess(res, { item });
  } catch (err) {
    next(err);
  }
}

export async function matches(req, res, next) {
  try {
    const result = await lostFoundService.getSuggestedMatches(req.auth, req.params.id);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
}

export async function createClaim(req, res, next) {
  try {
    const claim = await lostFoundService.submitClaim(req.auth, req.params.id, req.body);
    sendSuccess(res, { claim }, { statusCode: 201 });
  } catch (err) {
    next(err);
  }
}

export async function decideClaim(req, res, next) {
  try {
    const claim = await lostFoundService.decideClaim(
      req.auth,
      req.params.id,
      req.params.claimId,
      req.body,
      { ipAddress: req.ip || null }
    );
    sendSuccess(res, { claim });
  } catch (err) {
    next(err);
  }
}

export async function resolve(req, res, next) {
  try {
    const item = await lostFoundService.resolveItem(req.auth, req.params.id, {
      ipAddress: req.ip || null,
    });
    sendSuccess(res, { item });
  } catch (err) {
    next(err);
  }
}

export async function moderate(req, res, next) {
  try {
    const item = await lostFoundService.moderateItem(req.auth, req.params.id, req.body, {
      ipAddress: req.ip || null,
    });
    sendSuccess(res, { item });
  } catch (err) {
    next(err);
  }
}
