import { apiFetch } from './client.js';

export function fetchAnnouncements(params = {}) {
  const qs = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== '' && val !== null) {
      qs.set(key, String(val));
    }
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch(`/announcements${suffix}`);
}

export function createAnnouncement(payload) {
  return apiFetch('/announcements', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateAnnouncement(id, payload) {
  return apiFetch(`/announcements/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function submitAnnouncement(id) {
  return apiFetch(`/announcements/${id}/submit`, { method: 'POST' });
}

export function approveAnnouncement(id, { publishNow = true } = {}) {
  return apiFetch(`/announcements/${id}/approve`, {
    method: 'POST',
    body: JSON.stringify({ publishNow }),
  });
}

export function rejectAnnouncement(id, reason) {
  return apiFetch(`/announcements/${id}/reject`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

export function publishAnnouncement(id) {
  return apiFetch(`/announcements/${id}/publish`, { method: 'POST' });
}

export function archiveAnnouncement(id) {
  return apiFetch(`/announcements/${id}/archive`, { method: 'POST' });
}

export function uploadAnnouncementAttachment(id, file) {
  const formData = new FormData();
  formData.append('attachment', file);
  return apiFetch(`/announcements/${id}/attachments`, {
    method: 'POST',
    body: formData,
  });
}
