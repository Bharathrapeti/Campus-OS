import { apiFetch } from './client.js';

export function fetchComplaints(params = {}) {
  const qs = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== '' && val !== null) {
      qs.set(key, String(val));
    }
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch(`/complaints${suffix}`);
}

export function fetchComplaintById(id) {
  return apiFetch(`/complaints/${id}`);
}

export function createComplaint(payload) {
  return apiFetch('/complaints', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function uploadComplaintEvidence(id, file) {
  const formData = new FormData();
  formData.append('evidence', file);
  return apiFetch(`/complaints/${id}/evidence`, {
    method: 'POST',
    body: formData,
  });
}

export function assignComplaint(id, payload) {
  return apiFetch(`/complaints/${id}/assign`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function addComplaintComment(id, payload) {
  return apiFetch(`/complaints/${id}/comments`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateComplaintStatus(id, payload) {
  return apiFetch(`/complaints/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}
