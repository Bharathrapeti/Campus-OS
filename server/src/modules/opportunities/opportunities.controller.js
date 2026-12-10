import { sendSuccess } from '../../shared/response.js';
import * as opportunitiesService from './opportunities.service.js';

export async function list(req, res, next) {
  try {
    const result = await opportunitiesService.listOpportunities(req.auth, req.query);
    sendSuccess(res, { items: result.items }, { meta: result.meta });
  } catch (err) {
    next(err);
  }
}

export async function getById(req, res, next) {
  try {
    const opportunity = await opportunitiesService.getOpportunityById(req.auth, req.params.id);
    sendSuccess(res, { opportunity });
  } catch (err) {
    next(err);
  }
}

export async function create(req, res, next) {
  try {
    const opportunity = await opportunitiesService.createOpportunity(req.auth, req.body);
    sendSuccess(res, { opportunity }, { statusCode: 201 });
  } catch (err) {
    next(err);
  }
}

export async function update(req, res, next) {
  try {
    const opportunity = await opportunitiesService.updateOpportunity(
      req.auth,
      req.params.id,
      req.body
    );
    sendSuccess(res, { opportunity });
  } catch (err) {
    next(err);
  }
}

export async function submit(req, res, next) {
  try {
    const opportunity = await opportunitiesService.submitOpportunity(req.auth, req.params.id);
    sendSuccess(res, { opportunity });
  } catch (err) {
    next(err);
  }
}

export async function approve(req, res, next) {
  try {
    const opportunity = await opportunitiesService.approveOpportunity(req.auth, req.params.id, {
      ipAddress: req.ip || null,
    });
    sendSuccess(res, { opportunity });
  } catch (err) {
    next(err);
  }
}

export async function reject(req, res, next) {
  try {
    const opportunity = await opportunitiesService.rejectOpportunity(req.auth, req.params.id, {
      ipAddress: req.ip || null,
    });
    sendSuccess(res, { opportunity });
  } catch (err) {
    next(err);
  }
}

export async function toggleBookmark(req, res, next) {
  try {
    const result = await opportunitiesService.toggleBookmark(req.auth, req.params.id);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
}

export async function upsertApplication(req, res, next) {
  try {
    const application = await opportunitiesService.upsertApplication(
      req.auth,
      req.params.id,
      req.body
    );
    sendSuccess(res, { application }, { statusCode: 201 });
  } catch (err) {
    next(err);
  }
}
