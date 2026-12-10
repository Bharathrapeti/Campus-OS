import { AppError } from '../../errors/AppError.js';
import { sendSuccess } from '../../shared/response.js';
import * as announcementsService from './announcements.service.js';

export async function list(req, res, next) {
  try {
    const result = await announcementsService.listAnnouncements(req.auth, req.query);
    sendSuccess(res, { items: result.items }, { meta: result.meta });
  } catch (err) {
    next(err);
  }
}

export async function getById(req, res, next) {
  try {
    const announcement = await announcementsService.getAnnouncementById(req.auth, req.params.id);
    sendSuccess(res, { announcement });
  } catch (err) {
    next(err);
  }
}

export async function create(req, res, next) {
  try {
    const announcement = await announcementsService.createAnnouncement(req.auth, req.body);
    sendSuccess(res, { announcement }, { statusCode: 201 });
  } catch (err) {
    next(err);
  }
}

export async function update(req, res, next) {
  try {
    const announcement = await announcementsService.updateAnnouncement(
      req.auth,
      req.params.id,
      req.body
    );
    sendSuccess(res, { announcement });
  } catch (err) {
    next(err);
  }
}

export async function submit(req, res, next) {
  try {
    const announcement = await announcementsService.submitAnnouncement(req.auth, req.params.id);
    sendSuccess(res, { announcement });
  } catch (err) {
    next(err);
  }
}

export async function approve(req, res, next) {
  try {
    const announcement = await announcementsService.approveAnnouncement(
      req.auth,
      req.params.id,
      req.body,
      { ipAddress: req.ip || null }
    );
    sendSuccess(res, { announcement });
  } catch (err) {
    next(err);
  }
}

export async function reject(req, res, next) {
  try {
    const announcement = await announcementsService.rejectAnnouncement(
      req.auth,
      req.params.id,
      req.body,
      { ipAddress: req.ip || null }
    );
    sendSuccess(res, { announcement });
  } catch (err) {
    next(err);
  }
}

export async function publish(req, res, next) {
  try {
    const announcement = await announcementsService.publishAnnouncement(req.auth, req.params.id, {
      ipAddress: req.ip || null,
    });
    sendSuccess(res, { announcement });
  } catch (err) {
    next(err);
  }
}

export async function archive(req, res, next) {
  try {
    const announcement = await announcementsService.archiveAnnouncement(req.auth, req.params.id, {
      ipAddress: req.ip || null,
    });
    sendSuccess(res, { announcement });
  } catch (err) {
    next(err);
  }
}

export async function attachFile(req, res, next) {
  try {
    if (!req.file) {
      throw new AppError('Please attach a file under the "attachment" field', {
        statusCode: 400,
        code: 'FILE_REQUIRED',
      });
    }
    const announcement = await announcementsService.addAnnouncementAttachment(
      req.auth,
      req.params.id,
      req.file
    );
    sendSuccess(res, { announcement }, { statusCode: 201 });
  } catch (err) {
    next(err);
  }
}
