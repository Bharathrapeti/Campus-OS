import { apiFetch } from './client.js';

export function fetchEvents(params = {}) {
  const qs = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== '' && val !== null) {
      qs.set(key, String(val));
    }
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch(`/events${suffix}`);
}

export function fetchMyEventRegistrations() {
  return apiFetch('/events/my/registrations');
}

export function createEvent(payload) {
  return apiFetch('/events', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function submitEvent(eventId) {
  return apiFetch(`/events/${eventId}/submit`, { method: 'POST' });
}

export function approveEvent(eventId) {
  return apiFetch(`/events/${eventId}/approve`, { method: 'POST' });
}

export function rejectEvent(eventId, reason) {
  return apiFetch(`/events/${eventId}/reject`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export function registerForEvent(eventId) {
  return apiFetch(`/events/${eventId}/register`, { method: 'POST' });
}

export function cancelEventRegistration(eventId) {
  return apiFetch(`/events/${eventId}/register`, { method: 'DELETE' });
}

export function fetchEventRegistrations(eventId) {
  return apiFetch(`/events/${eventId}/registrations`);
}

export function checkInEventToken(eventId, token) {
  return apiFetch(`/events/${eventId}/check-in`, {
    method: 'POST',
    body: JSON.stringify({ token }),
  });
}

export function issueEventCertificates(eventId) {
  return apiFetch(`/events/${eventId}/certificates`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}
