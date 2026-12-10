import { useCallback, useEffect, useState } from 'react';
import { Check, Shield, UserCheck, XCircle } from 'lucide-react';
import {
  fetchAllDepartments,
  fetchUsers,
  updateUserRoles,
  updateUserStatus,
} from '../../api/users.js';
import { Badge } from '../../components/common/Badge.jsx';
import { Button } from '../../components/common/Button.jsx';
import { DataTable } from '../../components/common/DataTable.jsx';
import { FilterBar } from '../../components/common/FilterBar.jsx';
import { Alert } from '../../components/feedback/Alert.jsx';
import { Modal } from '../../components/feedback/Modal.jsx';
import { FormField, SelectInput } from '../../components/forms/FormField.jsx';
import { AppShell } from '../../components/layout/AppShell.jsx';
import { ROLE_LABELS } from '../../lib/navigation.js';
import { useAuth } from '../auth/useAuth.js';

const STATUS_BADGE_TONE = {
  ACTIVE: 'success',
  PENDING_VERIFICATION: 'warning',
  DISABLED: 'danger',
  REJECTED: 'danger',
};

export function UsersAdminPage() {
  const { user: currentUser } = useAuth();
  const isSuperAdmin = currentUser?.roles?.includes('SUPER_ADMIN');

  const [users, setUsers] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [deptFilter, setDeptFilter] = useState('');

  const [roleModalUser, setRoleModalUser] = useState(null);
  const [selectedRoleName, setSelectedRoleName] = useState('STUDENT');
  const [selectedDeptId, setSelectedDeptId] = useState('');
  const [savingRole, setSavingRole] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [usersData, deptData] = await Promise.all([
        fetchUsers({
          search: search.trim() || undefined,
          status: statusFilter || undefined,
          departmentId: deptFilter || undefined,
        }),
        fetchAllDepartments(),
      ]);
      setUsers(usersData.items || []);
      setDepartments(deptData.items || []);
    } catch (err) {
      setError(err.message || 'Unable to load users.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, deptFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleStatusChange(targetUserId, accountStatus) {
    setError('');
    setSuccessMsg('');
    try {
      await updateUserStatus(targetUserId, { accountStatus });
      setSuccessMsg(`Updated account status to ${accountStatus}.`);
      await loadData();
    } catch (err) {
      setError(err.message || 'Could not update account status.');
    }
  }

  function openRoleModal(targetUser) {
    setRoleModalUser(targetUser);
    const firstRole = targetUser.roleAssignments?.[0];
    setSelectedRoleName(firstRole?.roleName || 'STUDENT');
    setSelectedDeptId(firstRole?.departmentId || departments[0]?.id || '');
  }

  async function handleSaveRole(event) {
    event.preventDefault();
    if (!roleModalUser) return;
    setError('');
    setSuccessMsg('');
    setSavingRole(true);

    try {
      const assignment = {
        roleName: selectedRoleName,
        ...(selectedRoleName === 'DEPARTMENT_ADMIN' ? { departmentId: selectedDeptId } : {}),
      };
      await updateUserRoles(roleModalUser.id, { roles: [assignment] });
      setSuccessMsg(`Updated role assignment for ${roleModalUser.name}.`);
      setRoleModalUser(null);
      await loadData();
    } catch (err) {
      setError(err.message || 'Could not update role assignment.');
    } finally {
      setSavingRole(false);
    }
  }

  return (
    <AppShell
      title="User Verification & Roles"
      breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Users' }]}
    >
      <div className="space-y-5">
        {error && (
          <Alert variant="error" title="Action failed">
            {error}
          </Alert>
        )}
        {successMsg && (
          <Alert variant="success" title="Updated">
            {successMsg}
          </Alert>
        )}

        <FilterBar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search by name or email..."
        >
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700"
          >
            <option value="">All Statuses</option>
            <option value="PENDING_VERIFICATION">Pending Verification</option>
            <option value="ACTIVE">Active</option>
            <option value="DISABLED">Disabled</option>
            <option value="REJECTED">Rejected</option>
          </select>

          {isSuperAdmin && (
            <select
              aria-label="Filter by department"
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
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
        </FilterBar>

        <DataTable
          loading={loading}
          rows={users}
          emptyTitle="No matching users"
          emptyDescription="No accounts match the selected department or verification filters."
          columns={[
            {
              key: 'name',
              header: 'User',
              render: (row) => (
                <div>
                  <p className="font-medium text-slate-900">{row.name}</p>
                  <p className="text-xs text-slate-500">{row.email}</p>
                </div>
              ),
            },
            {
              key: 'department',
              header: 'Department & ID',
              render: (row) => {
                const dept =
                  row.studentProfile?.department || row.facultyProfile?.department || null;
                const identifier =
                  row.studentProfile?.studentIdentifier ||
                  row.facultyProfile?.employeeIdentifier ||
                  'Not onboarded';
                return (
                  <div>
                    <p className="text-slate-900">{dept ? dept.code : '—'}</p>
                    <p className="text-xs text-slate-500">{identifier}</p>
                  </div>
                );
              },
            },
            {
              key: 'roles',
              header: 'Roles',
              render: (row) => (
                <div className="flex flex-wrap gap-1">
                  {row.roles.map((r) => (
                    <Badge key={r} tone="info">
                      {ROLE_LABELS[r] || r}
                    </Badge>
                  ))}
                </div>
              ),
            },
            {
              key: 'accountStatus',
              header: 'Status',
              render: (row) => (
                <Badge tone={STATUS_BADGE_TONE[row.accountStatus] || 'neutral'}>
                  {row.accountStatus}
                </Badge>
              ),
            },
            {
              key: 'actions',
              header: 'Actions',
              render: (row) => (
                <div className="flex flex-wrap gap-1.5">
                  {row.accountStatus !== 'ACTIVE' && (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => handleStatusChange(row.id, 'ACTIVE')}
                    >
                      <Check className="h-3.5 w-3.5" />
                      Approve
                    </Button>
                  )}
                  {row.accountStatus === 'PENDING_VERIFICATION' && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleStatusChange(row.id, 'REJECTED')}
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject
                    </Button>
                  )}
                  {row.accountStatus === 'ACTIVE' && row.id !== currentUser?.id && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleStatusChange(row.id, 'DISABLED')}
                    >
                      Disable
                    </Button>
                  )}
                  {isSuperAdmin && (
                    <Button size="sm" variant="ghost" onClick={() => openRoleModal(row)}>
                      <Shield className="h-3.5 w-3.5" />
                      Role
                    </Button>
                  )}
                </div>
              ),
            },
          ]}
        />

        <Modal
          isOpen={Boolean(roleModalUser)}
          onClose={() => setRoleModalUser(null)}
          title={`Assign Role — ${roleModalUser?.name || ''}`}
          description="Role assignments are audited and enforced on all protected backend routes."
        >
          <form onSubmit={handleSaveRole} className="space-y-4">
            <FormField id="assign-role-select" label="Role" required>
              <SelectInput
                id="assign-role-select"
                value={selectedRoleName}
                onChange={(e) => setSelectedRoleName(e.target.value)}
              >
                <option value="STUDENT">Student</option>
                <option value="FACULTY">Faculty</option>
                <option value="DEPARTMENT_ADMIN">Department Admin</option>
                <option value="SUPER_ADMIN">Super Admin</option>
              </SelectInput>
            </FormField>

            {selectedRoleName === 'DEPARTMENT_ADMIN' && (
              <FormField id="assign-dept-select" label="Department Scope" required>
                <SelectInput
                  id="assign-dept-select"
                  value={selectedDeptId}
                  onChange={(e) => setSelectedDeptId(e.target.value)}
                  required
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.code})
                    </option>
                  ))}
                </SelectInput>
              </FormField>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setRoleModalUser(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={savingRole}>
                <UserCheck className="h-4 w-4" />
                Save Role
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    </AppShell>
  );
}
