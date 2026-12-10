import { sendSuccess } from '../../shared/response.js';
import * as analyticsService from './analytics.service.js';

export async function overview(req, res, next) {
  try {
    const data = await analyticsService.getAnalyticsOverview(req.auth, req.query);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
}

export async function eventsReport(req, res, next) {
  try {
    const items = await analyticsService.getEventsReport(req.auth, req.query);
    if (req.query.format === 'csv') {
      const csv = analyticsService.toCsv(
        [
          { key: 'title', label: 'Title' },
          { key: 'category', label: 'Category' },
          { key: 'status', label: 'Status' },
          { key: 'departmentCode', label: 'Department' },
          { key: 'startAt', label: 'Start Time (UTC)' },
          { key: 'capacity', label: 'Capacity' },
          { key: 'registeredCount', label: 'Registered' },
          { key: 'attendedCount', label: 'Attended' },
          { key: 'attendanceRatePercent', label: 'Attendance Rate (%)' },
          { key: 'certificatesIssued', label: 'Certificates Issued' },
        ],
        items
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="campusos-events-report.csv"');
      return res.send(csv);
    }

    return sendSuccess(res, { items });
  } catch (err) {
    return next(err);
  }
}

export async function complaintsReport(req, res, next) {
  try {
    const items = await analyticsService.getComplaintsReport(req.auth, req.query);
    if (req.query.format === 'csv') {
      const csv = analyticsService.toCsv(
        [
          { key: 'ticketNumber', label: 'Ticket Number' },
          { key: 'category', label: 'Category' },
          { key: 'departmentCode', label: 'Department' },
          { key: 'privacyLevel', label: 'Privacy Level' },
          { key: 'status', label: 'Status' },
          { key: 'createdAt', label: 'Created At (UTC)' },
          { key: 'resolvedAt', label: 'Resolved At (UTC)' },
        ],
        items
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="campusos-complaints-report.csv"');
      return res.send(csv);
    }

    return sendSuccess(res, { items });
  } catch (err) {
    return next(err);
  }
}

export async function auditLogs(req, res, next) {
  try {
    const result = await analyticsService.listAuditLogs(req.auth, req.query);
    sendSuccess(res, { items: result.items }, { meta: result.meta });
  } catch (err) {
    next(err);
  }
}

export function settings(req, res, next) {
  try {
    const settingsSummary = analyticsService.getPlatformSettingsSummary(req.auth);
    sendSuccess(res, { settings: settingsSummary });
  } catch (err) {
    next(err);
  }
}
