import { useCallback, useEffect, useState } from 'react';
import {
  Award,
  CalendarDays,
  Check,
  MapPin,
  Plus,
  QrCode,
  Send,
  Users,
  XCircle,
} from 'lucide-react';
import {
  approveEvent,
  cancelEventRegistration,
  checkInEventToken,
  createEvent,
  fetchEventRegistrations,
  fetchEvents,
  fetchMyEventRegistrations,
  issueEventCertificates,
  registerForEvent,
  rejectEvent,
  submitEvent,
} from '../../api/events.js';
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
import { DataTable } from '../../components/common/DataTable.jsx';
import { FilterBar } from '../../components/common/FilterBar.jsx';
import { Tabs } from '../../components/common/Tabs.jsx';
import { Alert } from '../../components/feedback/Alert.jsx';
import { EmptyState } from '../../components/feedback/EmptyState.jsx';
import { Modal } from '../../components/feedback/Modal.jsx';
import { CardSkeleton } from '../../components/feedback/Skeleton.jsx';
import { FormField, SelectInput, TextArea, TextInput } from '../../components/forms/FormField.jsx';
import { AppShell } from '../../components/layout/AppShell.jsx';
import { useAuth } from '../auth/useAuth.js';
import { QrCodePreview } from './QrCodePreview.jsx';

const EVENT_STATUS_TONE = {
  PUBLISHED: 'success',
  COMPLETED: 'info',
  PENDING_APPROVAL: 'warning',
  DRAFT: 'neutral',
  REJECTED: 'danger',
  CANCELLED: 'danger',
};

export function EventsPage({ defaultTab = 'discover' }) {
  const { user } = useAuth();
  const permissions = new Set(user?.permissions || []);
  const canCreate = permissions.has('EVENT_CREATE');
  const canApprove = permissions.has('EVENT_APPROVE');
  const canRegister = permissions.has('EVENT_REGISTER');

  const tabs = [
    { id: 'discover', label: 'Discover Events' },
    { id: 'my-regs', label: 'My Registrations & QR' },
    ...(canCreate ? [{ id: 'mine', label: 'Manage Events' }] : []),
    ...(canApprove ? [{ id: 'pending', label: 'Approval Queue' }] : []),
  ];

  const [activeTab, setActiveTab] = useState(
    tabs.some((t) => t.id === defaultTab) ? defaultTab : 'discover'
  );
  const [events, setEvents] = useState([]);
  const [myRegistrations, setMyRegistrations] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [search, setSearch] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [qrModalReg, setQrModalReg] = useState(null);
  const [rosterEvent, setRosterEvent] = useState(null);
  const [rosterRows, setRosterRows] = useState([]);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [scanToken, setScanToken] = useState('');
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    title: '',
    category: 'Workshop',
    venue: '',
    departmentId: '',
    capacity: '50',
    waitlistEnabled: true,
    startAt: '',
    endAt: '',
    registrationDeadline: '',
    description: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (activeTab === 'my-regs') {
        const data = await fetchMyEventRegistrations();
        setMyRegistrations(data.items || []);
      } else {
        const data = await fetchEvents({
          scope: activeTab,
          search: search.trim() || undefined,
        });
        setEvents(data.items || []);
      }
    } catch (err) {
      setError(err.message || 'Unable to load events.');
    } finally {
      setLoading(false);
    }
  }, [activeTab, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!canCreate) return;
    fetchAllDepartments()
      .then((data) => {
        const items = data.items || [];
        setDepartments(items);
        if (items.length > 0) {
          setForm((prev) => ({
            ...prev,
            departmentId: prev.departmentId || user?.departmentId || items[0].id,
          }));
        }
      })
      .catch(() => {});
  }, [canCreate, user?.departmentId]);

  async function handleCreateEvent(event) {
    event.preventDefault();
    setError('');
    setSuccessMsg('');
    setSaving(true);
    try {
      const created = await createEvent({
        title: form.title.trim(),
        category: form.category.trim(),
        venue: form.venue.trim(),
        departmentId: form.departmentId || null,
        capacity: Number(form.capacity),
        waitlistEnabled: form.waitlistEnabled,
        startAt: new Date(form.startAt).toISOString(),
        endAt: new Date(form.endAt).toISOString(),
        registrationDeadline: new Date(form.registrationDeadline).toISOString(),
        description: form.description.trim(),
      });
      await submitEvent(created.event.id);
      setSuccessMsg('Event created and submitted for approval.');
      setCreateOpen(false);
      await loadData();
    } catch (err) {
      setError(err.message || 'Could not create event.');
    } finally {
      setSaving(false);
    }
  }

  async function runAction(fn, msg) {
    setError('');
    setSuccessMsg('');
    try {
      await fn();
      setSuccessMsg(msg);
      await loadData();
    } catch (err) {
      setError(err.message || 'Action failed.');
    }
  }

  async function openRosterModal(ev) {
    setRosterEvent(ev);
    setRosterLoading(true);
    setScanToken('');
    try {
      const data = await fetchEventRegistrations(ev.id);
      setRosterRows(data.items || []);
    } catch (err) {
      setError(err.message || 'Unable to load event roster.');
    } finally {
      setRosterLoading(false);
    }
  }

  async function handleCheckIn(event) {
    event.preventDefault();
    if (!rosterEvent || !scanToken.trim()) return;
    setError('');
    setSuccessMsg('');
    try {
      const res = await checkInEventToken(rosterEvent.id, scanToken.trim());
      setSuccessMsg(`Checked in ${res.participant.name}.`);
      setScanToken('');
      const updated = await fetchEventRegistrations(rosterEvent.id);
      setRosterRows(updated.items || []);
    } catch (err) {
      setError(err.message || 'QR check-in failed.');
    }
  }

  async function handleIssueCertificates() {
    if (!rosterEvent) return;
    setError('');
    setSuccessMsg('');
    try {
      const res = await issueEventCertificates(rosterEvent.id);
      setSuccessMsg(`Issued ${res.issuedCount} verified certificate(s).`);
      const updated = await fetchEventRegistrations(rosterEvent.id);
      setRosterRows(updated.items || []);
    } catch (err) {
      setError(err.message || 'Could not issue certificates.');
    }
  }

  async function handleRejectConfirm(event) {
    event.preventDefault();
    if (!rejectTarget) return;
    setSaving(true);
    try {
      await rejectEvent(rejectTarget.id, rejectReason.trim());
      setSuccessMsg('Event returned to organizer with feedback.');
      setRejectTarget(null);
      setRejectReason('');
      await loadData();
    } catch (err) {
      setError(err.message || 'Rejection failed.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell
      title="Events & QR Attendance"
      breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Events' }]}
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
          <Tabs items={tabs} activeId={activeTab} onChange={setActiveTab} ariaLabel="Event views" />
          {canCreate && (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              Create Event
            </Button>
          )}
        </div>

        {activeTab !== 'my-regs' && (
          <FilterBar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search events by title or venue..."
          />
        )}

        {loading ? (
          <div className="grid gap-4 md:grid-cols-2">
            <CardSkeleton />
            <CardSkeleton />
          </div>
        ) : activeTab === 'my-regs' ? (
          myRegistrations.length === 0 ? (
            <EmptyState
              icon={QrCode}
              title="No active registrations"
              description="Register for a published campus event to receive your unique QR check-in pass."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {myRegistrations.map((reg) => (
                <Card key={reg.id}>
                  <CardHeader>
                    <div className="flex items-center justify-between gap-2">
                      <Badge tone={reg.status === 'REGISTERED' ? 'success' : 'warning'}>
                        {reg.status}
                      </Badge>
                      {reg.checkedInAt && <Badge tone="info">Checked In</Badge>}
                    </div>
                    <CardTitle className="mt-2">{reg.event.title}</CardTitle>
                    <CardDescription>
                      {reg.event.venue} • {new Date(reg.event.startAt).toLocaleString()}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {reg.certificate && (
                      <Alert variant="success" title="Certificate Verified">
                        Code: <span className="font-mono">{reg.certificate.certificateCode}</span>
                      </Alert>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {reg.checkInToken && (
                        <Button size="sm" onClick={() => setQrModalReg(reg)}>
                          <QrCode className="h-3.5 w-3.5" />
                          Show QR Pass
                        </Button>
                      )}
                      {!reg.checkedInAt && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            runAction(
                              () => cancelEventRegistration(reg.event.id),
                              'Registration cancelled.'
                            )
                          }
                        >
                          Cancel Registration
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )
        ) : events.length === 0 ? (
          <EmptyState
            icon={CalendarDays}
            title="No events found"
            description="No events match your current view."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {events.map((ev) => (
              <Card key={ev.id} className="flex flex-col justify-between">
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      <Badge tone="neutral">{ev.category}</Badge>
                      <Badge tone={EVENT_STATUS_TONE[ev.status] || 'neutral'}>{ev.status}</Badge>
                      {ev.clubEvent?.club && <Badge tone="info">{ev.clubEvent.club.name}</Badge>}
                    </div>
                    <span className="text-xs font-medium text-slate-500">
                      {ev.registeredCount}/{ev.capacity} filled
                    </span>
                  </div>
                  <CardTitle className="mt-2">{ev.title}</CardTitle>
                  <CardDescription className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5" />
                    {ev.venue} • {new Date(ev.startAt).toLocaleString()}
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4">
                  <p className="line-clamp-3 text-sm text-slate-700">{ev.description}</p>

                  {!ev.isEligible && ev.eligibilityReason && (
                    <Alert variant="warning" title="Eligibility note">
                      {ev.eligibilityReason}
                    </Alert>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <div className="flex flex-wrap gap-2">
                      {activeTab === 'discover' &&
                        canRegister &&
                        ev.status === 'PUBLISHED' &&
                        !ev.myRegistration &&
                        ev.isEligible && (
                          <Button
                            size="sm"
                            onClick={() =>
                              runAction(
                                () => registerForEvent(ev.id),
                                'Registered! View your QR pass under My Registrations.'
                              )
                            }
                          >
                            {ev.remainingCapacity > 0
                              ? 'Register'
                              : ev.waitlistEnabled
                                ? 'Join Waitlist'
                                : 'Full'}
                          </Button>
                        )}

                      {ev.myRegistration && (
                        <Badge tone="success">My status: {ev.myRegistration.status}</Badge>
                      )}

                      {ev.canManage && (
                        <Button size="sm" variant="outline" onClick={() => openRosterModal(ev)}>
                          <Users className="h-3.5 w-3.5" />
                          Roster & QR Check-In
                        </Button>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {activeTab === 'mine' &&
                        (ev.status === 'DRAFT' || ev.status === 'REJECTED') && (
                          <Button
                            size="sm"
                            onClick={() =>
                              runAction(() => submitEvent(ev.id), 'Event submitted for approval.')
                            }
                          >
                            <Send className="h-3.5 w-3.5" />
                            Submit
                          </Button>
                        )}

                      {activeTab === 'pending' && ev.status === 'PENDING_APPROVAL' && (
                        <>
                          <Button
                            size="sm"
                            onClick={() =>
                              runAction(() => approveEvent(ev.id), 'Event approved and published.')
                            }
                          >
                            <Check className="h-3.5 w-3.5" />
                            Approve & Publish
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setRejectTarget(ev);
                              setRejectReason('');
                            }}
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* QR Pass Modal */}
        <Modal
          isOpen={Boolean(qrModalReg)}
          onClose={() => setQrModalReg(null)}
          title={qrModalReg?.event?.title || 'Event Check-In Pass'}
          description="Present this unique token to an authorized event scanner at the venue."
        >
          {qrModalReg && <QrCodePreview token={qrModalReg.checkInToken} />}
        </Modal>

        {/* Organizer Roster & Check-In Modal */}
        <Modal
          isOpen={Boolean(rosterEvent)}
          onClose={() => setRosterEvent(null)}
          title={`Attendance & Roster — ${rosterEvent?.title || ''}`}
          description="Validate participant QR tokens server-side and issue verified certificates."
        >
          <div className="space-y-4">
            <form onSubmit={handleCheckIn} className="flex gap-2">
              <TextInput
                id="qr-scan-input"
                placeholder="Paste or scan participant check-in token..."
                value={scanToken}
                onChange={(e) => setScanToken(e.target.value)}
                required
              />
              <Button type="submit">
                <QrCode className="h-4 w-4" />
                Check In
              </Button>
            </form>

            <DataTable
              loading={rosterLoading}
              rows={rosterRows}
              emptyTitle="No registrations yet"
              emptyDescription="Registered participants will appear here."
              columns={[
                {
                  key: 'user',
                  header: 'Participant',
                  render: (r) => (
                    <div>
                      <p className="font-medium text-slate-900">{r.user.name}</p>
                      <p className="text-xs text-slate-500">{r.user.email}</p>
                    </div>
                  ),
                },
                {
                  key: 'status',
                  header: 'Status',
                  render: (r) => (
                    <Badge tone={r.checkedInAt ? 'success' : 'neutral'}>
                      {r.checkedInAt ? 'Attended' : r.status}
                    </Badge>
                  ),
                },
                {
                  key: 'certificate',
                  header: 'Certificate',
                  render: (r) =>
                    r.certificate ? (
                      <span className="font-mono text-xs text-emerald-700">
                        {r.certificate.certificateCode}
                      </span>
                    ) : (
                      '—'
                    ),
                },
              ]}
            />

            <div className="flex justify-end">
              <Button variant="secondary" onClick={handleIssueCertificates}>
                <Award className="h-4 w-4" />
                Issue Certificates to Attended
              </Button>
            </div>
          </div>
        </Modal>

        {/* Create Event Modal */}
        <Modal
          isOpen={createOpen}
          onClose={() => setCreateOpen(false)}
          title="Create Event"
          description="New events are submitted for approval before becoming visible for registration."
        >
          <form onSubmit={handleCreateEvent} className="space-y-4">
            <FormField id="ev-title" label="Event Title" required>
              <TextInput
                id="ev-title"
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                required
              />
            </FormField>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField id="ev-category" label="Category" required>
                <TextInput
                  id="ev-category"
                  value={form.category}
                  onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                  required
                />
              </FormField>
              <FormField id="ev-venue" label="Venue" required>
                <TextInput
                  id="ev-venue"
                  value={form.venue}
                  onChange={(e) => setForm((p) => ({ ...p, venue: e.target.value }))}
                  required
                />
              </FormField>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField id="ev-dept" label="Department">
                <SelectInput
                  id="ev-dept"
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
              <FormField id="ev-capacity" label="Capacity" required>
                <TextInput
                  id="ev-capacity"
                  type="number"
                  min={1}
                  value={form.capacity}
                  onChange={(e) => setForm((p) => ({ ...p, capacity: e.target.value }))}
                  required
                />
              </FormField>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <FormField id="ev-start" label="Start Time" required>
                <TextInput
                  id="ev-start"
                  type="datetime-local"
                  value={form.startAt}
                  onChange={(e) => setForm((p) => ({ ...p, startAt: e.target.value }))}
                  required
                />
              </FormField>
              <FormField id="ev-end" label="End Time" required>
                <TextInput
                  id="ev-end"
                  type="datetime-local"
                  value={form.endAt}
                  onChange={(e) => setForm((p) => ({ ...p, endAt: e.target.value }))}
                  required
                />
              </FormField>
              <FormField id="ev-deadline" label="Reg Deadline" required>
                <TextInput
                  id="ev-deadline"
                  type="datetime-local"
                  value={form.registrationDeadline}
                  onChange={(e) => setForm((p) => ({ ...p, registrationDeadline: e.target.value }))}
                  required
                />
              </FormField>
            </div>

            <FormField id="ev-desc" label="Description" required>
              <TextArea
                id="ev-desc"
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                required
              />
            </FormField>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                Create & Submit
              </Button>
            </div>
          </form>
        </Modal>

        {/* Reject Event Modal */}
        <Modal
          isOpen={Boolean(rejectTarget)}
          onClose={() => setRejectTarget(null)}
          title="Reject Event"
        >
          <form onSubmit={handleRejectConfirm} className="space-y-4">
            <FormField id="ev-reject-reason" label="Reason" required>
              <TextArea
                id="ev-reject-reason"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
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
