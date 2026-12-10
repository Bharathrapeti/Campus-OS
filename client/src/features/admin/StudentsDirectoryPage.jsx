import { useCallback, useEffect, useState } from 'react';
import { fetchAuthorizedStudents } from '../../api/users.js';
import { Badge } from '../../components/common/Badge.jsx';
import { DataTable } from '../../components/common/DataTable.jsx';
import { FilterBar } from '../../components/common/FilterBar.jsx';
import { Alert } from '../../components/feedback/Alert.jsx';
import { AppShell } from '../../components/layout/AppShell.jsx';

export function StudentsDirectoryPage() {
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [yearFilter, setYearFilter] = useState('');

  const loadStudents = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchAuthorizedStudents({
        search: search.trim() || undefined,
        academicYear: yearFilter || undefined,
      });
      setStudents(data.items || []);
    } catch (err) {
      setError(err.message || 'Unable to load authorized student directory.');
    } finally {
      setLoading(false);
    }
  }, [search, yearFilter]);

  useEffect(() => {
    loadStudents();
  }, [loadStudents]);

  return (
    <AppShell
      title="Students Directory"
      breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Students' }]}
    >
      <div className="space-y-5">
        {error && (
          <Alert variant="error" title="Access restricted">
            {error}
          </Alert>
        )}

        <FilterBar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search by name, ID, or programme..."
        >
          <select
            aria-label="Filter by academic year"
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700"
          >
            <option value="">All Academic Years</option>
            {[1, 2, 3, 4, 5, 6].map((y) => (
              <option key={y} value={y}>
                Year {y}
              </option>
            ))}
          </select>
        </FilterBar>

        <DataTable
          loading={loading}
          rows={students}
          emptyTitle="No students in your authorized scope"
          emptyDescription="Active verified students within your assigned department appear here."
          columns={[
            {
              key: 'name',
              header: 'Student',
              render: (row) => (
                <div>
                  <p className="font-medium text-slate-900">{row.name}</p>
                  <p className="text-xs text-slate-500">{row.email}</p>
                </div>
              ),
            },
            {
              key: 'studentIdentifier',
              header: 'Student ID',
              render: (row) => (
                <span className="font-mono text-xs text-slate-800">{row.studentIdentifier}</span>
              ),
            },
            {
              key: 'programme',
              header: 'Programme & Year',
              render: (row) => `${row.programme} (Year ${row.academicYear})`,
            },
            {
              key: 'department',
              header: 'Department',
              render: (row) => <Badge tone="neutral">{row.department?.code}</Badge>,
            },
            {
              key: 'skills',
              header: 'Skills',
              render: (row) => (
                <div className="flex flex-wrap gap-1">
                  {(row.skills || []).slice(0, 3).map((s) => (
                    <Badge key={s} tone="info">
                      {s}
                    </Badge>
                  ))}
                  {(!row.skills || row.skills.length === 0) && (
                    <span className="text-xs text-slate-400">—</span>
                  )}
                </div>
              ),
            },
          ]}
        />
      </div>
    </AppShell>
  );
}
