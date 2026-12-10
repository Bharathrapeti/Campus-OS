import { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import {
  fetchAnalyticsOverview,
  fetchComplaintsReport,
  fetchEventsReport,
  getCsvReportUrl,
} from '../../api/analytics.js';
import { fetchAllDepartments } from '../../api/users.js';
import { Badge } from '../../components/common/Badge.jsx';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/common/Card.jsx';
import { DataTable } from '../../components/common/DataTable.jsx';
import { Tabs } from '../../components/common/Tabs.jsx';
import { Alert } from '../../components/feedback/Alert.jsx';
import { CardSkeleton } from '../../components/feedback/Skeleton.jsx';
import { AppShell } from '../../components/layout/AppShell.jsx';
import { useAuth } from '../auth/useAuth.js';

export function ReportsAnalyticsPage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.roles?.includes('SUPER_ADMIN');

  const [tab, setTab] = useState('overview');
  const [departmentId, setDepartmentId] = useState('');
  const [departments, setDepartments] = useState([]);
  const [overview, setOverview] = useState(null);
  const [eventsRows, setEventsRows] = useState([]);
  const [complaintsRows, setComplaintsRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isSuperAdmin) {
      fetchAllDepartments()
        .then((d) => setDepartments(d.items || []))
        .catch(() => {});
    }
  }, [isSuperAdmin]);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = departmentId ? { departmentId } : {};
      const [ov, ev, cmp] = await Promise.all([
        fetchAnalyticsOverview(params),
        fetchEventsReport(params),
        fetchComplaintsReport(params),
      ]);
      setOverview(ov);
      setEventsRows(ev.items || []);
      setComplaintsRows(cmp.items || []);
    } catch (err) {
      setError(err.message || 'Unable to load analytics reports.');
    } finally {
      setLoading(false);
    }
  }, [departmentId]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const metrics = overview?.metrics;

  return (
    <AppShell
      title="Reports & Campus Analytics"
      breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Reports' }]}
    >
      <div className="space-y-5">
        {error && (
          <Alert variant="error" title="Access or load error">
            {error}
          </Alert>
        )}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Tabs
            items={[
              { id: 'overview', label: 'Overview Metrics' },
              { id: 'events', label: 'Events Report' },
              { id: 'complaints', label: 'Complaints Report' },
            ]}
            activeId={tab}
            onChange={setTab}
            ariaLabel="Analytics views"
          />

          {isSuperAdmin && (
            <select
              aria-label="Filter analytics by department"
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700"
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
          </div>
        ) : tab === 'overview' && metrics ? (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card>
                <CardHeader>
                  <CardDescription>Active Verified Users</CardDescription>
                  <CardTitle className="text-2xl tabular-nums">
                    {metrics.activeUsersCount}
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-0 text-xs text-slate-500">
                  {metrics.pendingVerificationCount} pending verification
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardDescription>Event Attendance Rate</CardDescription>
                  <CardTitle className="text-2xl tabular-nums">
                    {metrics.attendanceRatePercent}%
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-0 text-xs text-slate-500">
                  {metrics.totalAttendances} checked in / {metrics.totalRegistrations} registered
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardDescription>Active Clubs & Members</CardDescription>
                  <CardTitle className="text-2xl tabular-nums">
                    {metrics.activeClubMembershipsCount}
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-0 text-xs text-slate-500">
                  Across {metrics.activeClubsCount} active club(s)
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardDescription>Complaint Resolution</CardDescription>
                  <CardTitle className="text-2xl tabular-nums">
                    {metrics.complaintsResolved}/{metrics.complaintsTotal}
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-0 text-xs text-slate-500">
                  Avg resolution: {metrics.avgComplaintResolutionHours} hrs (
                  {metrics.complaintsOpen} open)
                </CardContent>
              </Card>
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Departmental Breakdown</h3>
              <DataTable
                rowKey={(r) => r.departmentId}
                rows={overview?.departmentalParticipation || []}
                columns={[
                  {
                    key: 'code',
                    header: 'Code',
                    render: (r) => <Badge tone="info">{r.code}</Badge>,
                  },
                  { key: 'name', header: 'Department' },
                  { key: 'studentsCount', header: 'Students' },
                  { key: 'eventsCount', header: 'Events' },
                  { key: 'complaintsCount', header: 'Complaints' },
                ]}
              />
            </div>
          </div>
        ) : tab === 'events' ? (
          <div className="space-y-3">
            <div className="flex justify-end">
              <a
                href={getCsvReportUrl('events', departmentId ? { departmentId } : {})}
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Export Events CSV
              </a>
            </div>
            <DataTable
              rows={eventsRows}
              emptyTitle="No events in report scope"
              columns={[
                { key: 'title', header: 'Event Title' },
                { key: 'departmentCode', header: 'Dept' },
                {
                  key: 'status',
                  header: 'Status',
                  render: (r) => <Badge tone="neutral">{r.status}</Badge>,
                },
                { key: 'registeredCount', header: 'Registered' },
                { key: 'attendedCount', header: 'Attended' },
                {
                  key: 'attendanceRatePercent',
                  header: 'Attendance %',
                  render: (r) => `${r.attendanceRatePercent}%`,
                },
                { key: 'certificatesIssued', header: 'Certificates' },
              ]}
            />
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex justify-end">
              <a
                href={getCsvReportUrl('complaints', departmentId ? { departmentId } : {})}
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Export Complaints CSV
              </a>
            </div>
            <DataTable
              rows={complaintsRows}
              emptyTitle="No complaints in report scope"
              columns={[
                { key: 'ticketNumber', header: 'Ticket' },
                { key: 'category', header: 'Category' },
                { key: 'departmentCode', header: 'Dept' },
                { key: 'privacyLevel', header: 'Privacy' },
                {
                  key: 'status',
                  header: 'Status',
                  render: (r) => <Badge tone="info">{r.status}</Badge>,
                },
              ]}
            />
          </div>
        )}
      </div>
    </AppShell>
  );
}
