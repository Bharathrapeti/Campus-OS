import { apiFetch } from './client.js';

export function fetchLostFoundItems(params = {}) {
  const qs = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== '' && val !== null) {
      qs.set(key, String(val));
    }
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch(`/lost-found${suffix}`);
}

export function fetchLostFoundItemById(id) {
  return apiFetch(`/lost-found/${id}`);
}

export function fetchLostFoundMatches(id) {
  return apiFetch(`/lost-found/${id}/matches`);
}

export function createLostFoundItem(payload) {
  return apiFetch('/lost-found', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function uploadLostFoundImage(id, file) {
  const formData = new FormData();
  formData.append('image', file);
  return apiFetch(`/lost-found/${id}/image`, {
    method: 'POST',
    body: formData,
  });
}

export function submitLostFoundClaim(id, message) {
  return apiFetch(`/lost-found/${id}/claims`, {
    method: 'POST',
    body: JSON.stringify({ message }),
  });
}

export function decideLostFoundClaim(itemId, claimId, decision) {
  return apiFetch(`/lost-found/${itemId}/claims/${claimId}/decision`, {
    method: 'POST',
    body: JSON.stringify({ decision }),
  });
}

export function resolveLostFoundItem(id) {
  return apiFetch(`/lost-found/${id}/resolve`, { method: 'POST' });
}

export function moderateLostFoundItem(id, payload) {
  return apiFetch(`/lost-found/${id}/moderate`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}
