import { AppError } from '../../errors/AppError.js';
import { sendSuccess } from '../../shared/response.js';
import * as eventsService from './events.service.js';

export async function list(req, res, next) {
  try {
    const result = await eventsService.listEvents(req.auth, req.query);
    sendSuccess(res, { items: result.items }, { meta: result.meta });
  } catch (err) {
    next(err);
  }
}

export async function myRegistrations(req, res, next) {
  try {
    const items = await eventsService.getMyRegistrations(req.auth.userId);
    sendSuccess(res, { items });
  } catch (err) {
    next(err);
  }
}

export async function getById(req, res, next) {
  try {
    const event = await eventsService.getEventById(req.auth, req.params.id);
    sendSuccess(res, { event });
  } catch (err) {
    next(err);
  }
}

export async function create(req, res, next) {
  try {
    const event = await eventsService.createEvent(req.auth, req.body);
    sendSuccess(res, { event }, { statusCode: 201 });
  } catch (err) {
    next(err);
  }
}

export async function update(req, res, next) {
  try {
    const event = await eventsService.updateEvent(req.auth, req.params.id, req.body);
    sendSuccess(res, { event });
  } catch (err) {
    next(err);
  }
}

export async function uploadPoster(req, res, next) {
  try {
    if (!req.file) {
      throw new AppError('Please attach an image file under the "poster" field', {
        statusCode: 400,
        code: 'FILE_REQUIRED',
      });
    }
    const event = await eventsService.uploadEventPoster(req.auth, req.params.id, req.file);
    sendSuccess(res, { event });
  } catch (err) {
    next(err);
  }
}

export async function submit(req, res, next) {
  try {
    const event = await eventsService.submitEvent(req.auth, req.params.id);
    sendSuccess(res, { event });
  } catch (err) {
    next(err);
  }
}

export async function approve(req, res, next) {
  try {
    const event = await eventsService.approveEvent(req.auth, req.params.id, {
      ipAddress: req.ip || null,
    });
    sendSuccess(res, { event });
  } catch (err) {
    next(err);
  }
}

export async function reject(req, res, next) {
  try {
    const event = await eventsService.rejectEvent(req.auth, req.params.id, req.body, {
      ipAddress: req.ip || null,
    });
    sendSuccess(res, { event });
  } catch (err) {
    next(err);
  }
}

export async function cancel(req, res, next) {
  try {
    const event = await eventsService.cancelEvent(req.auth, req.params.id, {
      ipAddress: req.ip || null,
    });
    sendSuccess(res, { event });
  } catch (err) {
    next(err);
  }
}

export async function register(req, res, next) {
  try {
    const registration = await eventsService.registerForEvent(req.auth, req.params.id);
    sendSuccess(res, { registration }, { statusCode: 201 });
  } catch (err) {
    next(err);
  }
}

export async function unregister(req, res, next) {
  try {
    const result = await eventsService.cancelRegistration(req.auth, req.params.id);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
}

export async function registrations(req, res, next) {
  try {
    const items = await eventsService.getEventRegistrations(req.auth, req.params.id);
    sendSuccess(res, { items });
  } catch (err) {
    next(err);
  }
}

export async function checkIn(req, res, next) {
  try {
    const result = await eventsService.checkInParticipant(req.auth, req.params.id, req.body);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
}

export async function issueCertificates(req, res, next) {
  try {
    const result = await eventsService.issueEventCertificates(req.auth, req.params.id, req.body);
    sendSuccess(res, result, { statusCode: 201 });
  } catch (err) {
    next(err);
  }
}
