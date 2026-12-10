import { sendSuccess } from '../../shared/response.js';
import * as clubsService from './clubs.service.js';

export async function list(req, res, next) {
  try {
    const result = await clubsService.listClubs(req.auth, req.query);
    sendSuccess(res, { items: result.items }, { meta: result.meta });
  } catch (err) {
    next(err);
  }
}

export async function getById(req, res, next) {
  try {
    const club = await clubsService.getClubById(req.auth, req.params.id);
    sendSuccess(res, { club });
  } catch (err) {
    next(err);
  }
}

export async function create(req, res, next) {
  try {
    const club = await clubsService.createClub(req.auth, req.body, {
      ipAddress: req.ip || null,
    });
    sendSuccess(res, { club }, { statusCode: 201 });
  } catch (err) {
    next(err);
  }
}

export async function approve(req, res, next) {
  try {
    const club = await clubsService.approveClub(req.auth, req.params.id, {
      ipAddress: req.ip || null,
    });
    sendSuccess(res, { club });
  } catch (err) {
    next(err);
  }
}

export async function update(req, res, next) {
  try {
    const club = await clubsService.updateClub(req.auth, req.params.id, req.body);
    sendSuccess(res, { club });
  } catch (err) {
    next(err);
  }
}

export async function assignCoordinator(req, res, next) {
  try {
    const result = await clubsService.assignCoordinator(req.auth, req.params.id, req.body, {
      ipAddress: req.ip || null,
    });
    sendSuccess(res, result, { statusCode: 201 });
  } catch (err) {
    next(err);
  }
}

export async function createPosition(req, res, next) {
  try {
    const position = await clubsService.createClubPosition(req.auth, req.params.id, req.body);
    sendSuccess(res, { position }, { statusCode: 201 });
  } catch (err) {
    next(err);
  }
}

export async function apply(req, res, next) {
  try {
    const application = await clubsService.applyForClub(req.auth, req.params.id);
    sendSuccess(res, { application }, { statusCode: 201 });
  } catch (err) {
    next(err);
  }
}

export async function listApplications(req, res, next) {
  try {
    const items = await clubsService.listClubApplications(req.auth, req.params.id);
    sendSuccess(res, { items });
  } catch (err) {
    next(err);
  }
}

export async function decideApplication(req, res, next) {
  try {
    const membership = await clubsService.decideApplication(
      req.auth,
      req.params.id,
      req.params.applicationId,
      req.body,
      { ipAddress: req.ip || null }
    );
    sendSuccess(res, { membership });
  } catch (err) {
    next(err);
  }
}

export async function listMembers(req, res, next) {
  try {
    const items = await clubsService.listClubMembers(req.auth, req.params.id);
    sendSuccess(res, { items });
  } catch (err) {
    next(err);
  }
}

export async function updateMember(req, res, next) {
  try {
    const membership = await clubsService.updateClubMember(
      req.auth,
      req.params.id,
      req.params.membershipId,
      req.body
    );
    sendSuccess(res, { membership });
  } catch (err) {
    next(err);
  }
}
