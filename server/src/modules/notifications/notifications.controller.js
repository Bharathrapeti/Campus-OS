import { sendSuccess } from '../../shared/response.js';
import * as notificationsService from './notifications.service.js';

export async function list(req, res, next) {
  try {
    const result = await notificationsService.listNotifications(req.auth.userId, req.query);
    sendSuccess(res, { items: result.items }, { meta: result.meta });
  } catch (err) {
    next(err);
  }
}

export async function markRead(req, res, next) {
  try {
    const notification = await notificationsService.markNotificationRead(
      req.auth.userId,
      req.params.id
    );
    sendSuccess(res, { notification });
  } catch (err) {
    next(err);
  }
}

export async function markAllRead(req, res, next) {
  try {
    const result = await notificationsService.markAllNotificationsRead(req.auth.userId);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
}

export async function getPreferences(req, res, next) {
  try {
    const preferences = await notificationsService.getPreferences(req.auth.userId);
    sendSuccess(res, { preferences });
  } catch (err) {
    next(err);
  }
}

export async function updatePreferences(req, res, next) {
  try {
    const preferences = await notificationsService.updatePreferences(req.auth.userId, req.body);
    sendSuccess(res, { preferences });
  } catch (err) {
    next(err);
  }
}
