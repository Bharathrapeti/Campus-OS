import { useCallback, useEffect, useState } from 'react';
import { Archive, Check, FileText, Megaphone, Paperclip, Plus, Send, XCircle } from 'lucide-react';
import {
  approveAnnouncement,
  archiveAnnouncement,
  createAnnouncement,
  fetchAnnouncements,
  publishAnnouncement,
  rejectAnnouncement,
  submitAnnouncement,
  uploadAnnouncementAttachment,
} from '../../api/announcements.js';
import { fetchAllDepartments } from '../../api/users.js';
import { Badge } from '../../components/common/Badge.jsx';
import { Button } from '../../components/common/Button.jsx';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/common/Card.jsx';
import { FilterBar } from '../../components/common/FilterBar.jsx';
import { Tabs } from '../../components/common/Tabs.jsx';
import { Alert } from '../../components/feedback/Alert.jsx';
import { EmptyState } from '../../components/feedback/EmptyState.jsx';
import { Modal } from '../../components/feedback/Modal.jsx';
import { CardSkeleton } from '../../components/feedback/Skeleton.jsx';
import { FormField, SelectInput, TextArea, TextInput } from '../../components/forms/FormField.jsx';
import { AppShell } from '../../components/layout/AppShell.jsx';
import { useAuth } from '../auth/useAuth.js';

const PRIORITY_TONE = {
  URGENT: 'danger',
  HIGH: 'warning',
  NORMAL: 'success',
  LOW: 'neutral',
};

const STATUS_TONE = {
  PUBLISHED: 'success',
  APPROVED: 'info',
  PENDING_APPROVAL: 'warning',
  DRAFT: 'neutral',
  REJECTED: 'danger',
  ARCHIVED: 'neutral',
};

function formatAudienceLabel(aud) {
  if (aud.audienceType === 'DEPARTMENT') {
    return aud.department ? `Dept: ${aud.department.code}` : 'Department';
  }
  if (aud.audienceType === 'ACADEMIC_YEAR') {
    const deptPrefix = aud.department ? `${aud.department.code} ` : '';
    return `${deptPrefix}Year ${aud.academicYear}`;
  }
  if (aud.audienceType === 'CLUB') {
    return aud.club ? `Club: ${aud.club.name}` : 'Club';
  }
  return aud.audienceType;
}

export function AnnouncementsPage() {
  const { user } = useAuth();
  const permissions = new Set(user?.permissions || []);
  const canCreate = permissions.has('ANNOUNCEMENT_CREATE');
  const canApprove = permissions.has('ANNOUNCEMENT_APPROVE');
  const canPublishDirect = permissions.has('ANNOUNCEMENT_PUBLISH');

  const tabs = [
    { id: 'feed', label: 'Campus Feed' },
    ...(canCreate ? [{ id: 'mine', label: 'My Drafts & Posts' }] : []),
    ...(canApprove ? [{ id: 'pending', label: 'Approval Queue' }] : []),
  ];

  const [activeScope, setActiveScope] = useState('feed');
  const [items, setItems] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');

  const [selectedItem, setSelectedItem] = useState(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    title: '',
    category: 'Academic',
    priority: 'NORMAL',
    body: '',
    audienceType: 'ALL',
    departmentId: '',
    academicYear: '1',
    expiresAt: '',
    attachmentFile: null,
  });

  const loadAnnouncements = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchAnnouncements({
        scope: activeScope,
        search: search.trim() || undefined,
        priority: priorityFilter || undefined,
      });
      setItems(data.items || []);
    } catch (err) {
      setError(err.message || 'Could not load announcements.');
    } finally {
      setLoading(false);
    }
  }, [activeScope, search, priorityFilter]);

  useEffect(() => {
    loadAnnouncements();
  }, [loadAnnouncements]);

  useEffect(() => {
    if (!canCreate) return;
    fetchAllDepartments()
      .then((data) => {
        const list = data.items || [];
        setDepartments(list);
        if (list.length > 0) {
          setForm((prev) => ({
            ...prev,
            departmentId: prev.departmentId || user?.departmentId || list[0].id,
          }));
        }
      })
      .catch(() => {});
  }, [canCreate, user?.departmentId]);

  async function handleCreate(submitMode) {
    setError('');
    setSuccessMsg('');
    setSaving(true);

    try {
      const audienceRule = {
        audienceType: form.audienceType,
        ...(form.audienceType === 'DEPARTMENT' ? { departmentId: form.departmentId } : {}),
        ...(form.audienceType === 'ACADEMIC_YEAR'
          ? {
              academicYear: Number(form.academicYear),
              ...(form.departmentId ? { departmentId: form.departmentId } : {}),
            }
          : {}),
      };

      const created = await createAnnouncement({
        title: form.title.trim(),
        category: form.category.trim(),
        priority: form.priority,
        body: form.body.trim(),
        expiresAt: form.expiresAt ? new Date(form.expiresAt).toISOString() : null,
        audiences: [audienceRule],
      });

      const announcementId = created.announcement.id;

      if (form.attachmentFile) {
        await uploadAnnouncementAttachment(announcementId, form.attachmentFile);
      }

      if (submitMode === 'submit') {
        await submitAnnouncement(announcementId);
        setSuccessMsg('Announcement submitted for approval.');
      } else if (submitMode === 'publish') {
        await publishAnnouncement(announcementId);
        setSuccessMsg('Announcement published to target audience.');
      } else {
        setSuccessMsg('Announcement saved as draft.');
      }

      setComposerOpen(false);
      setForm((prev) => ({ ...prev, title: '', body: '', expiresAt: '', attachmentFile: null }));
      await loadAnnouncements();
    } catch (err) {
      setError(err.message || 'Unable to save announcement.');
    } finally {
      setSaving(false);
    }
  }

  async function runWorkflowAction(fn, message) {
    setError('');
    setSuccessMsg('');
    try {
      await fn();
      setSuccessMsg(message);
      setSelectedItem(null);
      await loadAnnouncements();
    } catch (err) {
      setError(err.message || 'Workflow action failed.');
    }
  }

  async function handleRejectConfirm(event) {
    event.preventDefault();
    if (!rejectTarget) return;
    setSaving(true);
    try {
      await rejectAnnouncement(rejectTarget.id, rejectReason.trim());
      setSuccessMsg('Announcement returned to author with feedback.');
      setRejectTarget(null);
      setRejectReason('');
      await loadAnnouncements();
    } catch (err) {
      setError(err.message || 'Failed to reject announcement.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell
      title="Announcements"
      breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Announcements' }]}
    >
      <div className="space-y-5">
        {error && (
          <Alert variant="error" title="Error">
            {error}
          </Alert>
        )}
        {successMsg && (
          <Alert variant="success" title="Success">
            {successMsg}
          </Alert>
        )}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Tabs
            items={tabs}
            activeId={activeScope}
            onChange={setActiveScope}
            ariaLabel="Announcement views"
          />
          {canCreate && (
            <Button onClick={() => setComposerOpen(true)}>
              <Plus className="h-4 w-4" />
              New Announcement
            </Button>
          )}
        </div>

        <FilterBar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search announcements..."
        >
          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700"
          >
            <option value="">All Priorities</option>
            <option value="URGENT">Urgent</option>
            <option value="HIGH">High</option>
            <option value="NORMAL">Normal</option>
            <option value="LOW">Low</option>
          </select>
        </FilterBar>

        {loading ? (
          <div className="grid gap-4 md:grid-cols-2">
            <CardSkeleton />
            <CardSkeleton />
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={Megaphone}
            title="No announcements found"
            description={
              activeScope === 'feed'
                ? 'There are currently no active published announcements targeted to your account.'
                : activeScope === 'pending'
                  ? 'No announcements are waiting in your approval queue.'
                  : 'You have not created any announcements yet.'
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {items.map((item) => (
              <Card key={item.id} className="flex flex-col justify-between">
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={PRIORITY_TONE[item.priority] || 'neutral'}>
                        {item.priority}
                      </Badge>
                      <Badge tone="neutral">{item.category}</Badge>
                      {activeScope !== 'feed' && (
                        <Badge tone={STATUS_TONE[item.status] || 'neutral'}>{item.status}</Badge>
                      )}
                    </div>
                    {item.attachments?.length > 0 && (
                      <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                        <Paperclip className="h-3.5 w-3.5" />
                        {item.attachments.length}
                      </span>
                    )}
                  </div>
                  <CardTitle className="mt-2">{item.title}</CardTitle>
                  <CardDescription>
                    By {item.author?.name} •{' '}
                    {new Date(item.publishAt || item.createdAt).toLocaleDateString()}
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4">
                  <p className="line-clamp-3 text-sm text-slate-700">{item.body}</p>

                  <div className="flex flex-wrap gap-1.5">
                    {(item.audiences || []).map((aud) => (
                      <Badge key={aud.id} tone="info">
                        {formatAudienceLabel(aud)}
                      </Badge>
                    ))}
                  </div>

                  {item.status === 'REJECTED' && item.rejectionReason && (
                    <Alert variant="warning" title="Rejection feedback">
                      {item.rejectionReason}
                    </Alert>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <Button size="sm" variant="outline" onClick={() => setSelectedItem(item)}>
                      Read Full Notice
                    </Button>

                    <div className="flex flex-wrap gap-1.5">
                      {activeScope === 'mine' &&
                        (item.status === 'DRAFT' || item.status === 'REJECTED') && (
                          <Button
                            size="sm"
                            onClick={() =>
                              runWorkflowAction(
                                () => submitAnnouncement(item.id),
                                'Submitted for approval.'
                              )
                            }
                          >
                            <Send className="h-3.5 w-3.5" />
                            Submit
                          </Button>
                        )}

                      {activeScope === 'mine' && item.status === 'APPROVED' && (
                        <Button
                          size="sm"
                          onClick={() =>
                            runWorkflowAction(
                              () => publishAnnouncement(item.id),
                              'Announcement published.'
                            )
                          }
                        >
                          Publish
                        </Button>
                      )}

                      {activeScope === 'pending' && item.status === 'PENDING_APPROVAL' && (
                        <>
                          <Button
                            size="sm"
                            onClick={() =>
                              runWorkflowAction(
                                () =>
                                  approveAnnouncement(item.id, { publishNow: canPublishDirect }),
                                canPublishDirect
                                  ? 'Approved and published.'
                                  : 'Announcement approved.'
                              )
                            }
                          >
                            <Check className="h-3.5 w-3.5" />
                            {canPublishDirect ? 'Approve & Publish' : 'Approve'}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setRejectTarget(item);
                              setRejectReason('');
                            }}
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
                          </Button>
                        </>
                      )}

                      {activeScope !== 'feed' && item.status === 'PUBLISHED' && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            runWorkflowAction(
                              () => archiveAnnouncement(item.id),
                              'Announcement archived.'
                            )
                          }
                        >
                          <Archive className="h-3.5 w-3.5" />
                          Archive
                        </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Detail Modal */}
        <Modal
          isOpen={Boolean(selectedItem)}
          onClose={() => setSelectedItem(null)}
          title={selectedItem?.title || ''}
          description={
            selectedItem
              ? `${selectedItem.category} • Published by ${selectedItem.author?.name}`
              : ''
          }
        >
          {selectedItem && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-1.5">
                <Badge tone={PRIORITY_TONE[selectedItem.priority] || 'neutral'}>
                  {selectedItem.priority}
                </Badge>
                {(selectedItem.audiences || []).map((aud) => (
                  <Badge key={aud.id} tone="info">
                    {formatAudienceLabel(aud)}
                  </Badge>
                ))}
              </div>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                {selectedItem.body}
              </p>
              {selectedItem.attachments?.length > 0 && (
                <div className="space-y-2 border-t border-slate-100 pt-3">
                  <p className="text-xs font-semibold text-slate-600 uppercase">Attachments</p>
                  {selectedItem.attachments.map((att) => (
                    <a
                      key={att.id}
                      href={att.fileMetadata.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-emerald-800 hover:bg-emerald-50/40"
                    >
                      <FileText className="h-4 w-4" />
                      <span className="truncate">{att.fileMetadata.originalName}</span>
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </Modal>

        {/* Composer Modal */}
        <Modal
          isOpen={composerOpen}
          onClose={() => setComposerOpen(false)}
          title="Compose Announcement"
          description="Target specific departments, cohorts, or campus groups."
        >
          <div className="space-y-4">
            <FormField id="ann-title" label="Title" required>
              <TextInput
                id="ann-title"
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="Mid-semester schedule update"
                required
              />
            </FormField>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField id="ann-category" label="Category" required>
                <TextInput
                  id="ann-category"
                  value={form.category}
                  onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                  placeholder="Academic"
                  required
                />
              </FormField>
              <FormField id="ann-priority" label="Priority" required>
                <SelectInput
                  id="ann-priority"
                  value={form.priority}
                  onChange={(e) => setForm((p) => ({ ...p, priority: e.target.value }))}
                >
                  <option value="LOW">Low</option>
                  <option value="NORMAL">Normal</option>
                  <option value="HIGH">High</option>
                  <option value="URGENT">Urgent</option>
                </SelectInput>
              </FormField>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField id="ann-audience" label="Target Audience" required>
                <SelectInput
                  id="ann-audience"
                  value={form.audienceType}
                  onChange={(e) => setForm((p) => ({ ...p, audienceType: e.target.value }))}
                >
                  <option value="ALL">All Campus Users</option>
                  <option value="STUDENTS">Students Only</option>
                  <option value="FACULTY">Faculty Only</option>
                  <option value="DEPARTMENT">Specific Department</option>
                  <option value="ACADEMIC_YEAR">Academic Year</option>
                </SelectInput>
              </FormField>

              {(form.audienceType === 'DEPARTMENT' || form.audienceType === 'ACADEMIC_YEAR') && (
                <FormField id="ann-dept" label="Department">
                  <SelectInput
                    id="ann-dept"
                    value={form.departmentId}
                    onChange={(e) => setForm((p) => ({ ...p, departmentId: e.target.value }))}
                  >
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </SelectInput>
                </FormField>
              )}
            </div>

            {form.audienceType === 'ACADEMIC_YEAR' && (
              <FormField id="ann-year" label="Academic Year">
                <SelectInput
                  id="ann-year"
                  value={form.academicYear}
                  onChange={(e) => setForm((p) => ({ ...p, academicYear: e.target.value }))}
                >
                  {[1, 2, 3, 4, 5, 6].map((y) => (
                    <option key={y} value={y}>
                      Year {y}
                    </option>
                  ))}
                </SelectInput>
              </FormField>
            )}

            <FormField id="ann-body" label="Announcement Body" required>
              <TextArea
                id="ann-body"
                rows={4}
                value={form.body}
                onChange={(e) => setForm((p) => ({ ...p, body: e.target.value }))}
                placeholder="Write clear instructions, dates, and action items..."
              />
            </FormField>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField id="ann-expires" label="Optional Expiry Date">
                <TextInput
                  id="ann-expires"
                  type="datetime-local"
                  value={form.expiresAt}
                  onChange={(e) => setForm((p) => ({ ...p, expiresAt: e.target.value }))}
                />
              </FormField>
              <FormField id="ann-file" label="Optional Attachment (PNG/JPG/PDF)">
                <input
                  id="ann-file"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                  onChange={(e) =>
                    setForm((p) => ({ ...p, attachmentFile: e.target.files?.[0] || null }))
                  }
                  className="block w-full text-xs text-slate-600 file:mr-2 file:rounded-lg file:border file:border-slate-300 file:bg-white file:px-2.5 file:py-1.5 file:text-xs file:font-medium"
                />
              </FormField>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <Button variant="outline" disabled={saving} onClick={() => handleCreate('draft')}>
                Save Draft
              </Button>
              <Button variant="secondary" disabled={saving} onClick={() => handleCreate('submit')}>
                Submit for Approval
              </Button>
              {canPublishDirect && (
                <Button loading={saving} onClick={() => handleCreate('publish')}>
                  Publish Now
                </Button>
              )}
            </div>
          </div>
        </Modal>

        {/* Rejection Reason Modal */}
        <Modal
          isOpen={Boolean(rejectTarget)}
          onClose={() => setRejectTarget(null)}
          title="Reject Announcement"
          description="Provide clear feedback so the author can revise and resubmit."
        >
          <form onSubmit={handleRejectConfirm} className="space-y-4">
            <FormField id="reject-reason" label="Rejection Reason" required>
              <TextArea
                id="reject-reason"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Please narrow the target audience or clarify dates."
                required
              />
            </FormField>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setRejectTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="danger" loading={saving}>
                Confirm Rejection
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    </AppShell>
  );
}
