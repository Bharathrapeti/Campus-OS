import { apiFetch } from './client.js';

export function fetchClubs(params = {}) {
  const qs = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== '' && val !== null) {
      qs.set(key, String(val));
    }
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch(`/clubs${suffix}`);
}

export function fetchClubById(clubId) {
  return apiFetch(`/clubs/${clubId}`);
}

export function createClub(payload) {
  return apiFetch('/clubs', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function approveClub(clubId) {
  return apiFetch(`/clubs/${clubId}/approve`, { method: 'POST' });
}

export function applyToClub(clubId) {
  return apiFetch(`/clubs/${clubId}/applications`, { method: 'POST' });
}

export function fetchClubApplications(clubId) {
  return apiFetch(`/clubs/${clubId}/applications`);
}

export function decideClubApplication(clubId, applicationId, payload) {
  return apiFetch(`/clubs/${clubId}/applications/${applicationId}/decision`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchClubMembers(clubId) {
  return apiFetch(`/clubs/${clubId}/members`);
}

export function assignClubCoordinator(clubId, userId) {
  return apiFetch(`/clubs/${clubId}/coordinators`, {
    method: 'POST',
    body: JSON.stringify({ userId }),
  });
}
