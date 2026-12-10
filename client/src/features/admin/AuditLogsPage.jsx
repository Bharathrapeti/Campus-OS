import { useCallback, useEffect, useState } from 'react';
import { fetchAuditLogs } from '../../api/analytics.js';
import { Badge } from '../../components/common/Badge.jsx';
import { DataTable } from '../../components/common/DataTable.jsx';
import { FilterBar } from '../../components/common/FilterBar.jsx';
import { Alert } from '../../components/feedback/Alert.jsx';
import { AppShell } from '../../components/layout/AppShell.jsx';

export function AuditLogsPage() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionFilter, setActionFilter] = useState('');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchAuditLogs({
        action: actionFilter.trim() || undefined,
      });
      setLogs(data.items || []);
    } catch (err) {
      setError(err.message || 'Unable to load audit logs.');
    } finally {
      setLoading(false);
    }
  }, [actionFilter]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  return (
    <AppShell
      title="Audit Logs"
      breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Audit Logs' }]}
    >
      <div className="space-y-5">
        {error && (
          <Alert variant="error" title="Restricted">
            {error}
          </Alert>
        )}

        <FilterBar
          searchValue={actionFilter}
          onSearchChange={setActionFilter}
          searchPlaceholder="Filter by action (e.g. USER_ROLES_UPDATED)..."
        />

        <DataTable
          loading={loading}
          rows={logs}
          emptyTitle="No audit entries found"
          emptyDescription="Sensitive administrative and security actions appear here."
          columns={[
            {
              key: 'createdAt',
              header: 'Timestamp (UTC)',
              render: (r) => (
                <span className="font-mono text-xs text-slate-600">
                  {new Date(r.createdAt).toISOString()}
                </span>
              ),
            },
            {
              key: 'action',
              header: 'Action',
              render: (r) => <Badge tone="info">{r.action}</Badge>,
            },
            {
              key: 'actor',
              header: 'Actor',
              render: (r) => (r.actor ? `${r.actor.name} (${r.actor.email})` : 'System'),
            },
            {
              key: 'targetType',
              header: 'Target',
              render: (r) => (
                <span className="text-xs text-slate-700">
                  {r.targetType} {r.targetId ? `(${r.targetId})` : ''}
                </span>
              ),
            },
          ]}
        />
      </div>
    </AppShell>
  );
}
