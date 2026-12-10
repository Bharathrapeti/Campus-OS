import { useCallback, useEffect, useState } from 'react';
import { FileText, MessageSquareWarning, Plus, Send } from 'lucide-react';
import {
  addComplaintComment,
  createComplaint,
  fetchComplaintById,
  fetchComplaints,
  updateComplaintStatus,
  uploadComplaintEvidence,
} from '../../api/complaints.js';
import { fetchAllDepartments } from '../../api/users.js';
import { Badge } from '../../components/common/Badge.jsx';
import { Button } from '../../components/common/Button.jsx';
import { DataTable } from '../../components/common/DataTable.jsx';
import { FilterBar } from '../../components/common/FilterBar.jsx';
import { Tabs } from '../../components/common/Tabs.jsx';
import { Alert } from '../../components/feedback/Alert.jsx';
import { Modal } from '../../components/feedback/Modal.jsx';
import { FormField, SelectInput, TextArea, TextInput } from '../../components/forms/FormField.jsx';
import { AppShell } from '../../components/layout/AppShell.jsx';
import { useAuth } from '../auth/useAuth.js';

const STATUS_TONE = {
  SUBMITTED: 'neutral',
  UNDER_REVIEW: 'info',
  ASSIGNED: 'info',
  IN_PROGRESS: 'warning',
  WAITING_FOR_STUDENT: 'warning',
  RESOLVED: 'success',
  REJECTED: 'danger',
  REOPENED: 'warning',
  CLOSED: 'neutral',
};

export function ComplaintsPage() {
  const { user } = useAuth();
  const permissions = new Set(user?.permissions || []);
  const roles = new Set(user?.roles || []);

  const canCreate = permissions.has('COMPLAINT_CREATE');
  const canHandleAssigned = permissions.has('COMPLAINT_HANDLE_ASSIGNED');
  const canRouteDept = roles.has('DEPARTMENT_ADMIN');
  const isSuperAdmin = roles.has('SUPER_ADMIN');

  const tabs = [
    ...(canCreate ? [{ id: 'mine', label: 'My Complaints' }] : []),
    ...(canHandleAssigned ? [{ id: 'assigned', label: 'Assigned to Me' }] : []),
    ...(canRouteDept ? [{ id: 'department', label: 'Department Queue' }] : []),
    ...(isSuperAdmin ? [{ id: 'all', label: 'All Campus' }] : []),
  ];

  const [scope, setScope] = useState(tabs[0]?.id || 'mine');
  const [items, setItems] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    category: 'Infrastructure',
    departmentId: '',
    location: '',
    privacyLevel: 'CONFIDENTIAL',
    description: '',
    evidenceFile: null,
  });

  const [selectedComplaint, setSelectedComplaint] = useState(null);
  const [commentBody, setCommentBody] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [nextStatus, setNextStatus] = useState('');
  const [statusNote, setStatusNote] = useState('');

  const loadComplaints = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchComplaints({
        scope,
        status: statusFilter || undefined,
        search: search.trim() || undefined,
      });
      setItems(data.items || []);
    } catch (err) {
      setError(err.message || 'Unable to load complaints.');
    } finally {
      setLoading(false);
    }
  }, [scope, statusFilter, search]);

  useEffect(() => {
    loadComplaints();
  }, [loadComplaints]);

  useEffect(() => {
    fetchAllDepartments()
      .then((data) => setDepartments(data.items || []))
      .catch(() => {});
  }, []);

  async function openDetail(complaintId) {
    setError('');
    try {
      const data = await fetchComplaintById(complaintId);
      setSelectedComplaint(data.complaint);
      setNextStatus('');
      setStatusNote('');
      setCommentBody('');
      setIsInternalNote(false);
    } catch (err) {
      setError(err.message || 'Could not load complaint details.');
    }
  }

  async function handleCreate(event) {
    event.preventDefault();
    setError('');
    setSuccessMsg('');
    setSaving(true);
    try {
      const created = await createComplaint({
        category: form.category.trim(),
        departmentId: form.departmentId || null,
        location: form.location.trim() || null,
        privacyLevel: form.privacyLevel,
        description: form.description.trim(),
      });
      if (form.evidenceFile) {
        await uploadComplaintEvidence(created.complaint.id, form.evidenceFile);
      }
      setSuccessMsg(`Complaint submitted (${created.complaint.ticketNumber}).`);
      setCreateOpen(false);
      setForm((p) => ({ ...p, location: '', description: '', evidenceFile: null }));
      await loadComplaints();
    } catch (err) {
      setError(err.message || 'Unable to submit complaint.');
    } finally {
      setSaving(false);
    }
  }

  async function handleAddComment(event) {
    event.preventDefault();
    if (!selectedComplaint || !commentBody.trim()) return;
    setError('');
    try {
      const res = await addComplaintComment(selectedComplaint.id, {
        body: commentBody.trim(),
        isInternal: isInternalNote,
      });
      setSelectedComplaint(res.complaint);
      setCommentBody('');
      setIsInternalNote(false);
    } catch (err) {
      setError(err.message || 'Could not post comment.');
    }
  }

  async function handleStatusTransition(event) {
    event.preventDefault();
    if (!selectedComplaint || !nextStatus) return;
    setError('');
    setSuccessMsg('');
    try {
      const payload = {
        status: nextStatus,
        ...(nextStatus === 'RESOLVED'
          ? { resolutionSummary: statusNote.trim() }
          : { note: statusNote.trim() || undefined }),
      };
      const res = await updateComplaintStatus(selectedComplaint.id, payload);
      setSelectedComplaint(res.complaint);
      setSuccessMsg(`Complaint updated to ${nextStatus}.`);
      setNextStatus('');
      setStatusNote('');
      await loadComplaints();
    } catch (err) {
      setError(err.message || 'Status update failed.');
    }
  }

  return (
    <AppShell
      title="Complaints & Grievances"
      breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Complaints' }]}
    >
      <div className="space-y-5">
        {error && (
          <Alert variant="error" title="Error">
            {error}
          </Alert>
        )}
        {successMsg && (
          <Alert variant="success" title="Updated">
            {successMsg}
          </Alert>
        )}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {tabs.length > 0 && (
            <Tabs items={tabs} activeId={scope} onChange={setScope} ariaLabel="Complaint queues" />
          )}
          {canCreate && (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              Submit Complaint
            </Button>
          )}
        </div>

        <FilterBar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search by ticket, category, or keyword..."
        >
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700"
          >
            <option value="">All Statuses</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="UNDER_REVIEW">Under Review</option>
            <option value="ASSIGNED">Assigned</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="WAITING_FOR_STUDENT">Waiting for Student</option>
            <option value="RESOLVED">Resolved</option>
            <option value="REJECTED">Rejected</option>
            <option value="REOPENED">Reopened</option>
            <option value="CLOSED">Closed</option>
          </select>
        </FilterBar>

        <DataTable
          loading={loading}
          rows={items}
          emptyTitle="No complaints found"
          emptyDescription="Only complaints you submitted or are authorized to handle appear here."
          columns={[
            {
              key: 'ticketNumber',
              header: 'Ticket',
              render: (r) => (
                <div>
                  <p className="font-mono text-xs font-semibold text-slate-900">{r.ticketNumber}</p>
                  <p className="text-xs text-slate-500">{r.category}</p>
                </div>
              ),
            },
            {
              key: 'reporter',
              header: 'Reporter & Privacy',
              render: (r) => (
                <div>
                  <p className="text-sm text-slate-900">{r.reporter?.name}</p>
                  <p className="text-xs text-slate-500">{r.privacyLevel}</p>
                </div>
              ),
            },
            {
              key: 'department',
              header: 'Department',
              render: (r) => (r.department ? r.department.code : 'Campus Queue'),
            },
            {
              key: 'status',
              header: 'Status',
              render: (r) => <Badge tone={STATUS_TONE[r.status] || 'neutral'}>{r.status}</Badge>,
            },
            {
              key: 'actions',
              header: 'Details',
              render: (r) => (
                <Button size="sm" variant="outline" onClick={() => openDetail(r.id)}>
                  <MessageSquareWarning className="h-3.5 w-3.5" />
                  Track & Discuss
                </Button>
              ),
            },
          ]}
        />

        {/* Complaint Detail & Timeline Modal */}
        <Modal
          isOpen={Boolean(selectedComplaint)}
          onClose={() => setSelectedComplaint(null)}
          title={selectedComplaint ? `Ticket ${selectedComplaint.ticketNumber}` : ''}
          description={
            selectedComplaint
              ? `${selectedComplaint.category} • ${selectedComplaint.privacyLevel} • ${selectedComplaint.reporter?.name}`
              : ''
          }
        >
          {selectedComplaint && (
            <div className="max-h-[70vh] space-y-5 overflow-y-auto pr-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={STATUS_TONE[selectedComplaint.status] || 'neutral'}>
                  {selectedComplaint.status}
                </Badge>
                {selectedComplaint.department && (
                  <Badge tone="info">{selectedComplaint.department.name}</Badge>
                )}
              </div>

              <p className="whitespace-pre-wrap text-sm text-slate-700">
                {selectedComplaint.description}
              </p>

              {selectedComplaint.resolutionSummary && (
                <Alert variant="success" title="Resolution Summary">
                  {selectedComplaint.resolutionSummary}
                </Alert>
              )}

              {selectedComplaint.evidenceFile && (
                <a
                  href={selectedComplaint.evidenceFile.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-emerald-800 hover:bg-emerald-50/40"
                >
                  <FileText className="h-4 w-4" />
                  Download Protected Evidence ({selectedComplaint.evidenceFile.originalName})
                </a>
              )}

              {/* Immutable Status Timeline */}
              <div className="space-y-2 border-t border-slate-100 pt-3">
                <p className="text-xs font-semibold text-slate-600 uppercase">Status Timeline</p>
                <ul className="space-y-2 text-xs">
                  {(selectedComplaint.statusHistory || []).map((h) => (
                    <li
                      key={h.id}
                      className="flex items-start justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2"
                    >
                      <div>
                        <span className="font-semibold text-slate-900">{h.toStatus}</span>
                        {h.note && <p className="text-slate-600">{h.note}</p>}
                      </div>
                      <span className="shrink-0 text-slate-500">
                        {h.changedBy?.name} • {new Date(h.createdAt).toLocaleDateString()}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Status Transition Controls */}
              {(selectedComplaint.permissions.canHandleStaffActions ||
                (selectedComplaint.permissions.isReporter &&
                  selectedComplaint.status === 'RESOLVED')) && (
                <form
                  onSubmit={handleStatusTransition}
                  className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
                >
                  <p className="text-xs font-semibold text-slate-700 uppercase">Update Status</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <SelectInput
                      id="cmp-next-status"
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value)}
                      required
                    >
                      <option value="">Select next status...</option>
                      {selectedComplaint.permissions.canHandleStaffActions ? (
                        <>
                          <option value="UNDER_REVIEW">Under Review</option>
                          <option value="IN_PROGRESS">In Progress</option>
                          <option value="WAITING_FOR_STUDENT">Waiting for Student</option>
                          <option value="RESOLVED">Resolved</option>
                          <option value="REJECTED">Rejected</option>
                          <option value="CLOSED">Closed</option>
                        </>
                      ) : (
                        <>
                          <option value="CLOSED">Accept Resolution & Close</option>
                          <option value="REOPENED">Request Reopening</option>
                        </>
                      )}
                    </SelectInput>
                    <TextInput
                      id="cmp-status-note"
                      placeholder={
                        nextStatus === 'RESOLVED' ? 'Resolution summary...' : 'Optional note...'
                      }
                      value={statusNote}
                      onChange={(e) => setStatusNote(e.target.value)}
                    />
                  </div>
                  <Button type="submit" size="sm">
                    Apply Transition
                  </Button>
                </form>
              )}

              {/* Comments */}
              <div className="space-y-3 border-t border-slate-100 pt-3">
                <p className="text-xs font-semibold text-slate-600 uppercase">Comments</p>
                {(selectedComplaint.comments || []).map((c) => (
                  <div key={c.id} className="rounded-lg border border-slate-200 p-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900">{c.author?.name}</span>
                      {c.isInternal && <Badge tone="warning">Internal Staff Note</Badge>}
                    </div>
                    <p className="mt-1 text-slate-700">{c.body}</p>
                  </div>
                ))}

                <form onSubmit={handleAddComment} className="space-y-2">
                  <TextArea
                    id="cmp-comment"
                    rows={2}
                    placeholder="Write an update or reply..."
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                  />
                  <div className="flex items-center justify-between">
                    {selectedComplaint.permissions.canHandleStaffActions ? (
                      <label className="flex items-center gap-1.5 text-xs text-slate-600">
                        <input
                          type="checkbox"
                          checked={isInternalNote}
                          onChange={(e) => setIsInternalNote(e.target.checked)}
                        />
                        Internal staff note (hidden from reporter)
                      </label>
                    ) : (
                      <span />
                    )}
                    <Button type="submit" size="sm">
                      <Send className="h-3.5 w-3.5" />
                      Post Comment
                    </Button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </Modal>

        {/* Submit Complaint Modal */}
        <Modal
          isOpen={createOpen}
          onClose={() => setCreateOpen(false)}
          title="Submit Complaint or Grievance"
          description="Choose your privacy preference carefully before submitting."
        >
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField id="cmp-category" label="Category" required>
                <TextInput
                  id="cmp-category"
                  value={form.category}
                  onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                  required
                />
              </FormField>
              <FormField id="cmp-dept" label="Route to Department">
                <SelectInput
                  id="cmp-dept"
                  value={form.departmentId}
                  onChange={(e) => setForm((p) => ({ ...p, departmentId: e.target.value }))}
                >
                  <option value="">General Campus Queue</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </SelectInput>
              </FormField>
            </div>

            <FormField
              id="cmp-privacy"
              label="Privacy Option"
              hint={
                form.privacyLevel === 'CONFIDENTIAL'
                  ? 'Visible only to assigned department handlers and platform administrators.'
                  : 'Your name & email are hidden from department staff; only Super Admins retain audit oversight.'
              }
              required
            >
              <SelectInput
                id="cmp-privacy"
                value={form.privacyLevel}
                onChange={(e) => setForm((p) => ({ ...p, privacyLevel: e.target.value }))}
              >
                <option value="CONFIDENTIAL">Confidential (Visible to Assigned Staff)</option>
                <option value="ANONYMOUS_TO_DEPARTMENT">Anonymous to Department Staff</option>
              </SelectInput>
            </FormField>

            <FormField id="cmp-location" label="Campus Location (Optional)">
              <TextInput
                id="cmp-location"
                value={form.location}
                onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))}
                placeholder="Hostel Block C / Lab 2"
              />
            </FormField>

            <FormField id="cmp-desc" label="Complaint Description" required>
              <TextArea
                id="cmp-desc"
                rows={4}
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                required
              />
            </FormField>

            <FormField id="cmp-evidence" label="Optional Evidence (PNG/JPG/WebP/PDF)">
              <input
                id="cmp-evidence"
                type="file"
                accept="image/png,image/jpeg,image/webp,application/pdf"
                onChange={(e) =>
                  setForm((p) => ({ ...p, evidenceFile: e.target.files?.[0] || null }))
                }
                className="block w-full text-xs text-slate-600 file:mr-2 file:rounded-lg file:border file:border-slate-300 file:bg-white file:px-2.5 file:py-1.5 file:text-xs file:font-medium"
              />
            </FormField>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                Submit Complaint
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    </AppShell>
  );
}
