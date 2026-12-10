import { apiFetch } from './client.js';

export function fetchNotifications(params = {}) {
  const qs = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== '' && val !== null) {
      qs.set(key, String(val));
    }
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch(`/notifications${suffix}`);
}

export function markNotificationAsRead(id) {
  return apiFetch(`/notifications/${id}/read`, { method: 'PATCH' });
}

export function markAllNotificationsAsRead() {
  return apiFetch('/notifications/read-all', { method: 'POST' });
}

export function fetchNotificationPreferences() {
  return apiFetch('/notification-preferences');
}

export function updateNotificationPreferences(payload) {
  return apiFetch('/notification-preferences', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}
