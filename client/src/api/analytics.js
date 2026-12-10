import { apiFetch } from './client.js';

export function fetchMyPortfolio() {
  return apiFetch('/achievements/me');
}

export function toggleAchievementVisibility(id, isPublic) {
  return apiFetch(`/achievements/${id}/visibility`, {
    method: 'PATCH',
    body: JSON.stringify({ isPublic }),
  });
}

function buildQuery(params = {}) {
  const qs = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== '' && val !== null) {
      qs.set(key, String(val));
    }
  }
  return qs.toString() ? `?${qs.toString()}` : '';
}

export function fetchAnalyticsOverview(params = {}) {
  return apiFetch(`/admin/analytics/overview${buildQuery(params)}`);
}

export function fetchEventsReport(params = {}) {
  return apiFetch(`/admin/reports/events${buildQuery(params)}`);
}

export function fetchComplaintsReport(params = {}) {
  return apiFetch(`/admin/reports/complaints${buildQuery(params)}`);
}

export function getCsvReportUrl(reportType, params = {}) {
  const base = import.meta.env.VITE_API_BASE_URL || '/api/v1';
  return `${base}/admin/reports/${reportType}${buildQuery({ ...params, format: 'csv' })}`;
}

export function fetchAuditLogs(params = {}) {
  return apiFetch(`/admin/audit-logs${buildQuery(params)}`);
}

export function fetchPlatformSettings() {
  return apiFetch('/admin/settings');
}
