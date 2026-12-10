import { useCallback, useEffect, useState } from 'react';
import { Edit3, Plus } from 'lucide-react';
import { createDepartment, fetchAllDepartments, updateDepartment } from '../../api/users.js';
import { Badge } from '../../components/common/Badge.jsx';
import { Button } from '../../components/common/Button.jsx';
import { DataTable } from '../../components/common/DataTable.jsx';
import { Alert } from '../../components/feedback/Alert.jsx';
import { Modal } from '../../components/feedback/Modal.jsx';
import { FormField, TextInput } from '../../components/forms/FormField.jsx';
import { AppShell } from '../../components/layout/AppShell.jsx';
import { useAuth } from '../auth/useAuth.js';

export function DepartmentsAdminPage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.roles?.includes('SUPER_ADMIN');

  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingDept, setEditingDept] = useState(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [saving, setSaving] = useState(false);

  const loadDepartments = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchAllDepartments({ includeInactive: true });
      setDepartments(data.items || []);
    } catch (err) {
      setError(err.message || 'Could not load departments.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDepartments();
  }, [loadDepartments]);

  function openCreateModal() {
    setEditingDept(null);
    setName('');
    setCode('');
    setModalOpen(true);
  }

  function openEditModal(dept) {
    setEditingDept(dept);
    setName(dept.name);
    setCode(dept.code);
    setModalOpen(true);
  }

  async function handleSave(event) {
    event.preventDefault();
    setError('');
    setSuccessMsg('');
    setSaving(true);

    try {
      if (editingDept) {
        await updateDepartment(editingDept.id, { name: name.trim(), code: code.trim() });
        setSuccessMsg(`Updated department ${code.trim().toUpperCase()}.`);
      } else {
        await createDepartment({ name: name.trim(), code: code.trim() });
        setSuccessMsg(`Created department ${code.trim().toUpperCase()}.`);
      }
      setModalOpen(false);
      await loadDepartments();
    } catch (err) {
      setError(err.message || 'Unable to save department.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(dept) {
    setError('');
    setSuccessMsg('');
    try {
      await updateDepartment(dept.id, { isActive: !dept.isActive });
      setSuccessMsg(`${dept.code} marked ${!dept.isActive ? 'Active' : 'Inactive'}.`);
      await loadDepartments();
    } catch (err) {
      setError(err.message || 'Could not update department status.');
    }
  }

  return (
    <AppShell
      title="Departments"
      breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Departments' }]}
    >
      <div className="space-y-5">
        {error && (
          <Alert variant="error" title="Error">
            {error}
          </Alert>
        )}
        {successMsg && (
          <Alert variant="success" title="Saved">
            {successMsg}
          </Alert>
        )}

        <div className="flex items-center justify-between">
          <p className="text-sm text-slate-600">
            Academic departments used for user onboarding, announcements, and scoped administration.
          </p>
          {isSuperAdmin && (
            <Button onClick={openCreateModal}>
              <Plus className="h-4 w-4" />
              Add Department
            </Button>
          )}
        </div>

        <DataTable
          loading={loading}
          rows={departments}
          emptyTitle="No departments configured"
          emptyDescription="Create an academic department to organize student and faculty profiles."
          columns={[
            {
              key: 'code',
              header: 'Code',
              render: (row) => <span className="font-semibold text-slate-900">{row.code}</span>,
            },
            {
              key: 'name',
              header: 'Department Name',
            },
            {
              key: 'isActive',
              header: 'Status',
              render: (row) => (
                <Badge tone={row.isActive ? 'success' : 'neutral'}>
                  {row.isActive ? 'Active' : 'Inactive'}
                </Badge>
              ),
            },
            ...(isSuperAdmin
              ? [
                  {
                    key: 'actions',
                    header: 'Actions',
                    render: (row) => (
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline" onClick={() => openEditModal(row)}>
                          <Edit3 className="h-3.5 w-3.5" />
                          Edit
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => handleToggleActive(row)}>
                          {row.isActive ? 'Deactivate' : 'Activate'}
                        </Button>
                      </div>
                    ),
                  },
                ]
              : []),
          ]}
        />

        <Modal
          isOpen={modalOpen}
          onClose={() => setModalOpen(false)}
          title={editingDept ? `Edit Department (${editingDept.code})` : 'Create Department'}
        >
          <form onSubmit={handleSave} className="space-y-4">
            <FormField id="dept-name" label="Department Name" required>
              <TextInput
                id="dept-name"
                placeholder="Information Technology"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </FormField>

            <FormField id="dept-code" label="Department Code" required>
              <TextInput
                id="dept-code"
                placeholder="IT"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
              />
            </FormField>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                {editingDept ? 'Save Changes' : 'Create Department'}
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    </AppShell>
  );
}
