import { apiFetch } from './client.js';

export function fetchOpportunities(params = {}) {
  const qs = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== '' && val !== null) {
      qs.set(key, String(val));
    }
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch(`/opportunities${suffix}`);
}

export function createOpportunity(payload) {
  return apiFetch('/opportunities', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function submitOpportunity(id) {
  return apiFetch(`/opportunities/${id}/submit`, { method: 'POST' });
}

export function approveOpportunity(id) {
  return apiFetch(`/opportunities/${id}/approve`, { method: 'POST' });
}

export function rejectOpportunity(id) {
  return apiFetch(`/opportunities/${id}/reject`, { method: 'POST' });
}

export function toggleOpportunityBookmark(id) {
  return apiFetch(`/opportunities/${id}/bookmark`, { method: 'POST' });
}

export function trackOpportunityApplication(id, status, notes = null) {
  return apiFetch(`/opportunities/${id}/applications`, {
    method: 'POST',
    body: JSON.stringify({ status, notes }),
  });
}
