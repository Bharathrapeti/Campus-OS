import { useCallback, useEffect, useState } from 'react';
import {
  Bookmark,
  Briefcase,
  Check,
  ExternalLink,
  Plus,
  Send,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  approveOpportunity,
  createOpportunity,
  fetchOpportunities,
  rejectOpportunity,
  submitOpportunity,
  toggleOpportunityBookmark,
  trackOpportunityApplication,
} from '../../api/opportunities.js';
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

export function OpportunitiesPage() {
  const { user } = useAuth();
  const permissions = new Set(user?.permissions || []);
  const canPublish = permissions.has('OPPORTUNITY_PUBLISH');
  const canApprove = permissions.has('OPPORTUNITY_APPROVE');

  const tabs = [
    { id: 'browse', label: 'Browse Opportunities' },
    { id: 'recommended', label: 'Recommended' },
    { id: 'bookmarks', label: 'Saved & Tracked' },
    ...(canPublish ? [{ id: 'mine', label: 'Manage Posts' }] : []),
    ...(canApprove ? [{ id: 'pending', label: 'Approval Queue' }] : []),
  ];

  const [scope, setScope] = useState('browse');
  const [typeFilter, setTypeFilter] = useState('');
  const [search, setSearch] = useState('');
  const [items, setItems] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    provider: '',
    title: '',
    type: 'INTERNSHIP',
    departmentId: '',
    location: '',
    isRemote: false,
    applicationUrl: 'https://',
    deadline: '',
    skillsText: '',
    description: '',
  });

  const loadOpportunities = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchOpportunities({
        scope,
        type: typeFilter || undefined,
        search: search.trim() || undefined,
      });
      setItems(data.items || []);
    } catch (err) {
      setError(err.message || 'Unable to load opportunities.');
    } finally {
      setLoading(false);
    }
  }, [scope, typeFilter, search]);

  useEffect(() => {
    loadOpportunities();
  }, [loadOpportunities]);

  useEffect(() => {
    if (!canPublish) return;
    fetchAllDepartments()
      .then((data) => setDepartments(data.items || []))
      .catch(() => {});
  }, [canPublish]);

  async function handleCreate(event) {
    event.preventDefault();
    setError('');
    setSuccessMsg('');
    setSaving(true);
    try {
      const created = await createOpportunity({
        provider: form.provider.trim(),
        title: form.title.trim(),
        type: form.type,
        departmentId: form.departmentId || null,
        location: form.location.trim() || null,
        isRemote: form.isRemote,
        applicationUrl: form.applicationUrl.trim(),
        deadline: new Date(form.deadline).toISOString(),
        requiredSkills: form.skillsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        description: form.description.trim(),
      });
      await submitOpportunity(created.opportunity.id);
      setSuccessMsg('Opportunity created and submitted for approval.');
      setCreateOpen(false);
      await loadOpportunities();
    } catch (err) {
      setError(err.message || 'Could not create opportunity.');
    } finally {
      setSaving(false);
    }
  }

  async function runAction(fn, msg) {
    setError('');
    setSuccessMsg('');
    try {
      await fn();
      if (msg) setSuccessMsg(msg);
      await loadOpportunities();
    } catch (err) {
      setError(err.message || 'Action failed.');
    }
  }

  return (
    <AppShell
      title="Opportunities"
      breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Opportunities' }]}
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
          <Tabs items={tabs} activeId={scope} onChange={setScope} ariaLabel="Opportunity views" />
          {canPublish && (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              Post Opportunity
            </Button>
          )}
        </div>

        <FilterBar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search by role, provider, or keyword..."
        >
          <select
            aria-label="Filter by opportunity type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700"
          >
            <option value="">All Types</option>
            <option value="INTERNSHIP">Internship</option>
            <option value="HACKATHON">Hackathon</option>
            <option value="SCHOLARSHIP">Scholarship</option>
            <option value="RESEARCH">Research</option>
            <option value="WORKSHOP">Workshop</option>
            <option value="OTHER">Other</option>
          </select>
        </FilterBar>

        {loading ? (
          <div className="grid gap-4 md:grid-cols-2">
            <CardSkeleton />
            <CardSkeleton />
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={Briefcase}
            title="No opportunities found"
            description={
              scope === 'recommended'
                ? 'Update your profile skills and interests to see rule-based recommendations.'
                : 'No published opportunities match your filters.'
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {items.map((opp) => (
              <Card key={opp.id} className="flex flex-col justify-between">
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      <Badge tone="info">{opp.type}</Badge>
                      {opp.isRemote && <Badge tone="success">Remote</Badge>}
                      {opp.department && <Badge tone="neutral">{opp.department.code}</Badge>}
                      {scope !== 'browse' && scope !== 'recommended' && (
                        <Badge tone="warning">{opp.status}</Badge>
                      )}
                    </div>
                    <span className="text-xs text-slate-500">
                      Due {new Date(opp.deadline).toLocaleDateString()}
                    </span>
                  </div>
                  <CardTitle className="mt-2">{opp.title}</CardTitle>
                  <CardDescription>
                    {opp.provider}
                    {opp.location ? ` • ${opp.location}` : ''}
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4">
                  <p className="line-clamp-3 text-sm text-slate-700">{opp.description}</p>

                  {opp.skills?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {opp.skills.map((skill) => (
                        <Badge key={skill} tone="neutral">
                          {skill}
                        </Badge>
                      ))}
                    </div>
                  )}

                  {opp.matchReasons?.length > 0 && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5 text-xs text-emerald-900">
                      <p className="flex items-center gap-1 font-semibold">
                        <Sparkles className="h-3.5 w-3.5" />
                        Rule-Based Match ({opp.matchScore}%)
                      </p>
                      <p className="mt-0.5 text-emerald-800">{opp.matchReasons.join(' • ')}</p>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={opp.applicationUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#15803D] px-3 text-xs font-medium text-white hover:bg-[#166534]"
                      >
                        Apply Link
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>

                      {opp.status === 'PUBLISHED' && (
                        <>
                          <Button
                            size="sm"
                            variant={opp.isBookmarked ? 'secondary' : 'outline'}
                            onClick={() => runAction(() => toggleOpportunityBookmark(opp.id))}
                          >
                            <Bookmark className="h-3.5 w-3.5" />
                            {opp.isBookmarked ? 'Saved' : 'Save'}
                          </Button>

                          <select
                            aria-label={`Application status for ${opp.title}`}
                            value={opp.myApplication?.status || ''}
                            onChange={(e) => {
                              if (!e.target.value) return;
                              runAction(
                                () => trackOpportunityApplication(opp.id, e.target.value),
                                `Application status set to ${e.target.value}.`
                              );
                            }}
                            className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700"
                          >
                            <option value="">Track status...</option>
                            <option value="SAVED">Saved</option>
                            <option value="APPLIED">Applied</option>
                            <option value="INTERVIEWING">Interviewing</option>
                            <option value="OFFERED">Offered</option>
                            <option value="REJECTED">Rejected</option>
                            <option value="WITHDRAWN">Withdrawn</option>
                          </select>
                        </>
                      )}
                    </div>

                    {scope === 'mine' && opp.status === 'DRAFT' && (
                      <Button
                        size="sm"
                        onClick={() =>
                          runAction(() => submitOpportunity(opp.id), 'Submitted for approval.')
                        }
                      >
                        <Send className="h-3.5 w-3.5" />
                        Submit
                      </Button>
                    )}

                    {scope === 'pending' && opp.status === 'PENDING_APPROVAL' && (
                      <div className="flex gap-1.5">
                        <Button
                          size="sm"
                          onClick={() =>
                            runAction(() => approveOpportunity(opp.id), 'Opportunity published.')
                          }
                        >
                          <Check className="h-3.5 w-3.5" />
                          Publish
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            runAction(() => rejectOpportunity(opp.id), 'Opportunity rejected.')
                          }
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Reject
                        </Button>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Post Opportunity Modal */}
        <Modal
          isOpen={createOpen}
          onClose={() => setCreateOpen(false)}
          title="Post Campus Opportunity"
          description="Submitted opportunities undergo review before publishing to eligible students."
        >
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField id="opp-provider" label="Provider / Organization" required>
                <TextInput
                  id="opp-provider"
                  value={form.provider}
                  onChange={(e) => setForm((p) => ({ ...p, provider: e.target.value }))}
                  required
                />
              </FormField>
              <FormField id="opp-type" label="Type" required>
                <SelectInput
                  id="opp-type"
                  value={form.type}
                  onChange={(e) => setForm((p) => ({ ...p, type: e.target.value }))}
                >
                  <option value="INTERNSHIP">Internship</option>
                  <option value="HACKATHON">Hackathon</option>
                  <option value="SCHOLARSHIP">Scholarship</option>
                  <option value="RESEARCH">Research</option>
                  <option value="WORKSHOP">Workshop</option>
                  <option value="OTHER">Other</option>
                </SelectInput>
              </FormField>
            </div>

            <FormField id="opp-title" label="Opportunity Title" required>
              <TextInput
                id="opp-title"
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                required
              />
            </FormField>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField id="opp-url" label="Application URL (https://)" required>
                <TextInput
                  id="opp-url"
                  type="url"
                  value={form.applicationUrl}
                  onChange={(e) => setForm((p) => ({ ...p, applicationUrl: e.target.value }))}
                  required
                />
              </FormField>
              <FormField id="opp-deadline" label="Deadline" required>
                <TextInput
                  id="opp-deadline"
                  type="datetime-local"
                  value={form.deadline}
                  onChange={(e) => setForm((p) => ({ ...p, deadline: e.target.value }))}
                  required
                />
              </FormField>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField id="opp-dept" label="Department Eligibility">
                <SelectInput
                  id="opp-dept"
                  value={form.departmentId}
                  onChange={(e) => setForm((p) => ({ ...p, departmentId: e.target.value }))}
                >
                  <option value="">All Departments</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </SelectInput>
              </FormField>
              <FormField id="opp-skills" label="Required Skills" hint="Comma-separated">
                <TextInput
                  id="opp-skills"
                  placeholder="React, PostgreSQL, Python"
                  value={form.skillsText}
                  onChange={(e) => setForm((p) => ({ ...p, skillsText: e.target.value }))}
                />
              </FormField>
            </div>

            <FormField id="opp-desc" label="Description" required>
              <TextArea
                id="opp-desc"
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
      </div>
    </AppShell>
  );
}
