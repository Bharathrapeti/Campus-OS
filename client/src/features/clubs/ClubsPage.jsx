import { useCallback, useEffect, useState } from 'react';
import { Check, Plus, Shield, UserPlus, Users, XCircle } from 'lucide-react';
import {
  applyToClub,
  approveClub,
  createClub,
  decideClubApplication,
  fetchClubApplications,
  fetchClubMembers,
  fetchClubs,
} from '../../api/clubs.js';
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
import { FormField, TextArea, TextInput } from '../../components/forms/FormField.jsx';
import { AppShell } from '../../components/layout/AppShell.jsx';
import { useAuth } from '../auth/useAuth.js';

const CLUB_STATUS_TONE = {
  ACTIVE: 'success',
  PENDING: 'warning',
  INACTIVE: 'neutral',
};

export function ClubsPage({ defaultTab = 'discover' }) {
  const { user } = useAuth();
  const permissions = new Set(user?.permissions || []);
  const canApproveClubs = permissions.has('CLUB_APPROVE');

  const tabs = [
    { id: 'discover', label: 'Discover Clubs' },
    { id: 'mine', label: 'My Clubs' },
    ...(canApproveClubs ? [{ id: 'pending', label: 'Pending Approval' }] : []),
  ];

  const [activeTab, setActiveTab] = useState(
    tabs.some((t) => t.id === defaultTab) ? defaultTab : 'discover'
  );
  const [clubs, setClubs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [search, setSearch] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    category: 'Technical',
    description: '',
    contactPolicy: '',
    membershipRules: '',
  });

  const [manageClub, setManageClub] = useState(null);
  const [manageMode, setManageMode] = useState('applications');
  const [applications, setApplications] = useState([]);
  const [members, setMembers] = useState([]);
  const [manageLoading, setManageLoading] = useState(false);

  const loadClubs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchClubs({
        scope: activeTab,
        search: search.trim() || undefined,
      });
      setClubs(data.items || []);
    } catch (err) {
      setError(err.message || 'Unable to load clubs.');
    } finally {
      setLoading(false);
    }
  }, [activeTab, search]);

  useEffect(() => {
    loadClubs();
  }, [loadClubs]);

  async function handleCreateClub(event) {
    event.preventDefault();
    setError('');
    setSuccessMsg('');
    setSaving(true);
    try {
      await createClub({
        name: form.name.trim(),
        category: form.category.trim(),
        description: form.description.trim(),
        contactPolicy: form.contactPolicy.trim() || null,
        membershipRules: form.membershipRules.trim() || null,
      });
      setSuccessMsg(
        canApproveClubs ? 'Club created and activated.' : 'Club proposal submitted for approval.'
      );
      setCreateOpen(false);
      setForm({
        name: '',
        category: 'Technical',
        description: '',
        contactPolicy: '',
        membershipRules: '',
      });
      await loadClubs();
    } catch (err) {
      setError(err.message || 'Unable to create club.');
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
      await loadClubs();
    } catch (err) {
      setError(err.message || 'Action failed.');
    }
  }

  async function openManageModal(club, mode = 'applications') {
    setManageClub(club);
    setManageMode(mode);
    setManageLoading(true);
    setError('');
    try {
      const [appsData, membersData] = await Promise.all([
        club.canManage ? fetchClubApplications(club.id) : Promise.resolve({ items: [] }),
        fetchClubMembers(club.id),
      ]);
      setApplications(appsData.items || []);
      setMembers(membersData.items || []);
    } catch (err) {
      setError(err.message || 'Unable to load club management details.');
    } finally {
      setManageLoading(false);
    }
  }

  async function handleDecision(applicationId, decision) {
    if (!manageClub) return;
    setError('');
    setSuccessMsg('');
    try {
      await decideClubApplication(manageClub.id, applicationId, { decision });
      setSuccessMsg(`Application ${decision === 'ACCEPT' ? 'accepted' : 'rejected'}.`);
      await openManageModal(manageClub, manageMode);
      await loadClubs();
    } catch (err) {
      setError(err.message || 'Could not process application decision.');
    }
  }

  return (
    <AppShell
      title="Clubs & Organizations"
      breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Clubs' }]}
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
          <Tabs items={tabs} activeId={activeTab} onChange={setActiveTab} ariaLabel="Club views" />
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            {canApproveClubs ? 'Create Club' : 'Propose Club'}
          </Button>
        </div>

        <FilterBar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search clubs by name or topic..."
        />

        {loading ? (
          <div className="grid gap-4 md:grid-cols-2">
            <CardSkeleton />
            <CardSkeleton />
          </div>
        ) : clubs.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No clubs found"
            description="No clubs match the selected filter."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {clubs.map((club) => (
              <Card key={club.id} className="flex flex-col justify-between">
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      <Badge tone="neutral">{club.category}</Badge>
                      <Badge tone={CLUB_STATUS_TONE[club.status] || 'neutral'}>{club.status}</Badge>
                      {club.canManage && <Badge tone="info">Coordinator</Badge>}
                    </div>
                    <span className="text-xs font-medium text-slate-500">
                      {club.memberCount} member(s)
                    </span>
                  </div>
                  <CardTitle className="mt-2">{club.name}</CardTitle>
                  <CardDescription>
                    {club.department
                      ? `${club.department.name} (${club.department.code})`
                      : 'Campus-wide Club'}
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4">
                  <p className="line-clamp-3 text-sm text-slate-700">{club.description}</p>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <div className="flex flex-wrap gap-2">
                      {club.status === 'ACTIVE' && !club.myMembership && (
                        <Button
                          size="sm"
                          onClick={() =>
                            runAction(
                              () => applyToClub(club.id),
                              'Membership application submitted.'
                            )
                          }
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          Apply to Join
                        </Button>
                      )}

                      {club.myMembership && (
                        <Badge
                          tone={
                            club.myMembership.status === 'ACTIVE'
                              ? 'success'
                              : club.myMembership.status === 'APPLIED'
                                ? 'warning'
                                : 'neutral'
                          }
                        >
                          {club.myMembership.status === 'ACTIVE'
                            ? club.myMembership.position?.title || 'Active Member'
                            : `Application: ${club.myMembership.status}`}
                        </Badge>
                      )}

                      {(club.canManage || club.myMembership?.status === 'ACTIVE') && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            openManageModal(club, club.canManage ? 'applications' : 'members')
                          }
                        >
                          <Shield className="h-3.5 w-3.5" />
                          {club.canManage ? 'Manage Club' : 'View Members'}
                        </Button>
                      )}
                    </div>

                    {activeTab === 'pending' && club.status === 'PENDING' && canApproveClubs && (
                      <Button
                        size="sm"
                        onClick={() =>
                          runAction(() => approveClub(club.id), 'Club approved and activated.')
                        }
                      >
                        <Check className="h-3.5 w-3.5" />
                        Approve Club
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Manage / Roster Modal */}
        <Modal
          isOpen={Boolean(manageClub)}
          onClose={() => setManageClub(null)}
          title={manageClub?.name || 'Club Management'}
          description="Membership applications and active member roster."
        >
          {manageClub && (
            <div className="space-y-4">
              {manageClub.canManage && (
                <Tabs
                  items={[
                    { id: 'applications', label: `Applications (${applications.length})` },
                    { id: 'members', label: `Members (${members.length})` },
                  ]}
                  activeId={manageMode}
                  onChange={setManageMode}
                />
              )}

              {manageMode === 'applications' && manageClub.canManage ? (
                <DataTable
                  loading={manageLoading}
                  rows={applications}
                  emptyTitle="No pending applications"
                  emptyDescription="New student membership applications will appear here."
                  columns={[
                    {
                      key: 'user',
                      header: 'Applicant',
                      render: (r) => (
                        <div>
                          <p className="font-medium text-slate-900">{r.user.name}</p>
                          <p className="text-xs text-slate-500">{r.user.email}</p>
                        </div>
                      ),
                    },
                    {
                      key: 'actions',
                      header: 'Decision',
                      render: (r) => (
                        <div className="flex gap-1.5">
                          <Button size="sm" onClick={() => handleDecision(r.id, 'ACCEPT')}>
                            <Check className="h-3.5 w-3.5" />
                            Accept
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleDecision(r.id, 'REJECT')}
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
                          </Button>
                        </div>
                      ),
                    },
                  ]}
                />
              ) : (
                <DataTable
                  loading={manageLoading}
                  rows={members}
                  emptyTitle="No active members"
                  emptyDescription="Approved members appear here."
                  columns={[
                    {
                      key: 'user',
                      header: 'Member',
                      render: (r) => (
                        <div>
                          <p className="font-medium text-slate-900">{r.user.name}</p>
                          <p className="text-xs text-slate-500">{r.user.email}</p>
                        </div>
                      ),
                    },
                    {
                      key: 'position',
                      header: 'Position',
                      render: (r) => r.position?.title || 'Member',
                    },
                  ]}
                />
              )}
            </div>
          )}
        </Modal>

        {/* Create Club Modal */}
        <Modal
          isOpen={createOpen}
          onClose={() => setCreateOpen(false)}
          title={canApproveClubs ? 'Create Club' : 'Propose a Campus Club'}
        >
          <form onSubmit={handleCreateClub} className="space-y-4">
            <FormField id="club-name" label="Club Name" required>
              <TextInput
                id="club-name"
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                required
              />
            </FormField>
            <FormField id="club-category" label="Category" required>
              <TextInput
                id="club-category"
                value={form.category}
                onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                required
              />
            </FormField>
            <FormField id="club-desc" label="Description" required>
              <TextArea
                id="club-desc"
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                required
              />
            </FormField>
            <FormField id="club-rules" label="Membership Rules">
              <TextArea
                id="club-rules"
                rows={2}
                value={form.membershipRules}
                onChange={(e) => setForm((p) => ({ ...p, membershipRules: e.target.value }))}
              />
            </FormField>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                {canApproveClubs ? 'Create Club' : 'Submit Proposal'}
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    </AppShell>
  );
}
