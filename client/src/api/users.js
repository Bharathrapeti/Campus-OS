import { apiFetch } from './client.js';

export function updateMyProfile(payload) {
  return apiFetch('/users/me', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function uploadMyAvatar(file) {
  const formData = new FormData();
  formData.append('avatar', file);
  return apiFetch('/users/me/avatar', {
    method: 'POST',
    body: formData,
  });
}

export function fetchUsers(params = {}) {
  const qs = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== '' && val !== null) {
      qs.set(key, String(val));
    }
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch(`/users${suffix}`);
}

export function updateUserStatus(userId, payload) {
  return apiFetch(`/users/${userId}/status`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function updateUserRoles(userId, payload) {
  return apiFetch(`/users/${userId}/roles`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function fetchAuthorizedStudents(params = {}) {
  const qs = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== '' && val !== null) {
      qs.set(key, String(val));
    }
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch(`/users/students${suffix}`);
}

export function fetchAllDepartments({ includeInactive = false } = {}) {
  return apiFetch(`/departments${includeInactive ? '?includeInactive=true' : ''}`);
}

export function createDepartment(payload) {
  return apiFetch('/departments', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateDepartment(departmentId, payload) {
  return apiFetch(`/departments/${departmentId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}
