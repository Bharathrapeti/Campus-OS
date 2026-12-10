import { apiFetch } from './client.js';

export function registerAccount(payload) {
  return apiFetch('/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function loginAccount(payload) {
  return apiFetch('/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function loginWithGoogle(idToken) {
  return apiFetch('/auth/google', {
    method: 'POST',
    body: JSON.stringify({ idToken }),
  });
}

export function logoutAccount() {
  return apiFetch('/auth/logout', {
    method: 'POST',
    retryOnUnauthorized: false,
  });
}

export function fetchCurrentAuth() {
  return apiFetch('/auth/me');
}

export function fetchMyProfile() {
  return apiFetch('/users/me');
}

export function submitOnboardingProfile(payload) {
  return apiFetch('/users/me/onboarding', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchDepartments() {
  return apiFetch('/departments');
}
