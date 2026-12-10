import { useCallback, useEffect, useState } from 'react';
import { Check, Compass, MapPin, Plus, ShieldAlert, Sparkles, XCircle } from 'lucide-react';
import {
  createLostFoundItem,
  decideLostFoundClaim,
  fetchLostFoundItemById,
  fetchLostFoundItems,
  fetchLostFoundMatches,
  moderateLostFoundItem,
  resolveLostFoundItem,
  submitLostFoundClaim,
  uploadLostFoundImage,
} from '../../api/lostFound.js';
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

const STATUS_TONE = {
  OPEN: 'success',
  CLAIMED: 'warning',
  RESOLVED: 'info',
  REMOVED: 'danger',
  ARCHIVED: 'neutral',
};

export function LostFoundPage() {
  const { user } = useAuth();
  const canModerate = (user?.permissions || []).includes('LOST_FOUND_MODERATE');

  const tabs = [
    { id: 'public', label: 'Browse Listings' },
    { id: 'mine', label: 'My Reports & Claims' },
    ...(canModerate ? [{ id: 'moderation', label: 'Moderation' }] : []),
  ];

  const [scope, setScope] = useState('public');
  const [typeFilter, setTypeFilter] = useState('');
  const [search, setSearch] = useState('');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [reportOpen, setReportOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    type: 'LOST',
    title: '',
    category: 'Electronics',
    location: '',
    incidentDate: new Date().toISOString().slice(0, 10),
    description: '',
    imageFile: null,
  });

  const [detailItem, setDetailItem] = useState(null);
  const [matchesData, setMatchesData] = useState({ disclaimer: '', items: [] });
  const [claimMessage, setClaimMessage] = useState('');

  const loadItems = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchLostFoundItems({
        scope,
        type: typeFilter || undefined,
        search: search.trim() || undefined,
      });
      setItems(data.items || []);
    } catch (err) {
      setError(err.message || 'Unable to load lost & found listings.');
    } finally {
      setLoading(false);
    }
  }, [scope, typeFilter, search]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  async function openItemDetail(itemId) {
    setError('');
    try {
      const [detailRes, matchesRes] = await Promise.all([
        fetchLostFoundItemById(itemId),
        fetchLostFoundMatches(itemId),
      ]);
      setDetailItem(detailRes.item);
      setMatchesData(matchesRes);
      setClaimMessage('');
    } catch (err) {
      setError(err.message || 'Could not load item details.');
    }
  }

  async function handleCreateReport(event) {
    event.preventDefault();
    setError('');
    setSuccessMsg('');
    setSaving(true);
    try {
      const created = await createLostFoundItem({
        type: form.type,
        title: form.title.trim(),
        category: form.category.trim(),
        location: form.location.trim(),
        incidentDate: new Date(form.incidentDate).toISOString(),
        description: form.description.trim(),
      });
      if (form.imageFile) {
        await uploadLostFoundImage(created.item.id, form.imageFile);
      }
      setSuccessMsg('Item report submitted.');
      setReportOpen(false);
      setForm((p) => ({ ...p, title: '', location: '', description: '', imageFile: null }));
      await loadItems();
    } catch (err) {
      setError(err.message || 'Could not submit report.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmitClaim(event) {
    event.preventDefault();
    if (!detailItem) return;
    setError('');
    setSuccessMsg('');
    setSaving(true);
    try {
      await submitLostFoundClaim(detailItem.id, claimMessage.trim());
      setSuccessMsg('Claim submitted securely to the reporter.');
      setClaimMessage('');
      await openItemDetail(detailItem.id);
    } catch (err) {
      setError(err.message || 'Could not submit claim.');
    } finally {
      setSaving(false);
    }
  }

  async function handleClaimDecision(claimId, decision) {
    if (!detailItem) return;
    setError('');
    setSuccessMsg('');
    try {
      await decideLostFoundClaim(detailItem.id, claimId, decision);
      setSuccessMsg(`Claim ${decision.toLowerCase()}.`);
      await openItemDetail(detailItem.id);
      await loadItems();
    } catch (err) {
      setError(err.message || 'Could not update claim.');
    }
  }

  async function handleResolve(itemId) {
    setError('');
    setSuccessMsg('');
    try {
      await resolveLostFoundItem(itemId);
      setSuccessMsg('Listing marked resolved.');
      setDetailItem(null);
      await loadItems();
    } catch (err) {
      setError(err.message || 'Could not resolve listing.');
    }
  }

  async function handleModerate(itemId, status) {
    setError('');
    setSuccessMsg('');
    try {
      await moderateLostFoundItem(itemId, { status });
      setSuccessMsg(`Listing marked ${status}.`);
      setDetailItem(null);
      await loadItems();
    } catch (err) {
      setError(err.message || 'Moderation failed.');
    }
  }

  return (
    <AppShell
      title="Lost & Found"
      breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Lost & Found' }]}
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
          <Tabs items={tabs} activeId={scope} onChange={setScope} ariaLabel="Lost & Found views" />
          <Button onClick={() => setReportOpen(true)}>
            <Plus className="h-4 w-4" />
            Report Lost / Found Item
          </Button>
        </div>

        <FilterBar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search by item, keyword, or location..."
        >
          <select
            aria-label="Filter by type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700"
          >
            <option value="">All Types</option>
            <option value="LOST">Lost</option>
            <option value="FOUND">Found</option>
          </select>
        </FilterBar>

        {loading ? (
          <div className="grid gap-4 md:grid-cols-2">
            <CardSkeleton />
            <CardSkeleton />
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={Compass}
            title="No lost & found listings"
            description="No reports match your current filters."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {items.map((item) => (
              <Card key={item.id} className="flex flex-col justify-between">
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex gap-1.5">
                      <Badge tone={item.type === 'LOST' ? 'danger' : 'info'}>{item.type}</Badge>
                      <Badge tone="neutral">{item.category}</Badge>
                      <Badge tone={STATUS_TONE[item.status] || 'neutral'}>{item.status}</Badge>
                    </div>
                    <span className="text-xs text-slate-500">
                      {new Date(item.incidentDate).toLocaleDateString()}
                    </span>
                  </div>
                  <CardTitle className="mt-2">{item.title}</CardTitle>
                  <CardDescription className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5" />
                    {item.location} • Reported by {item.reporter?.name}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {item.imageFile && (
                    <img
                      src={item.imageFile.url}
                      alt={item.title}
                      className="h-40 w-full rounded-lg border border-slate-200 object-cover"
                    />
                  )}
                  <p className="line-clamp-3 text-sm text-slate-700">{item.description}</p>
                  <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                    <Button size="sm" variant="outline" onClick={() => openItemDetail(item.id)}>
                      Inspect & Possible Matches
                    </Button>
                    {canModerate && item.status !== 'REMOVED' && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleModerate(item.id, 'REMOVED')}
                      >
                        <ShieldAlert className="h-3.5 w-3.5" />
                        Remove
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Item Detail, Possible Matches & Claims Modal */}
        <Modal
          isOpen={Boolean(detailItem)}
          onClose={() => setDetailItem(null)}
          title={detailItem ? `${detailItem.type}: ${detailItem.title}` : ''}
          description={
            detailItem
              ? `${detailItem.category} • ${detailItem.location} (${new Date(detailItem.incidentDate).toLocaleDateString()})`
              : ''
          }
        >
          {detailItem && (
            <div className="max-h-[70vh] space-y-5 overflow-y-auto pr-1">
              <p className="text-sm text-slate-700">{detailItem.description}</p>

              {/* Possible Matches Section */}
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 uppercase">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-700" />
                  Possible Match Suggestions
                </div>
                {matchesData.disclaimer && (
                  <p className="text-xs text-slate-600">{matchesData.disclaimer}</p>
                )}
                {matchesData.items?.length > 0 ? (
                  <ul className="space-y-2">
                    {matchesData.items.map((m) => (
                      <li
                        key={m.id}
                        className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">
                            {m.candidateItem.type}: {m.candidateItem.title}
                          </span>
                          <Badge tone="info">{Math.round(m.score * 100)}% match</Badge>
                        </div>
                        <p className="mt-1 text-slate-500">
                          {m.candidateItem.location} • {m.matchReasons.join(' • ')}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-500">No close rule-based matches found yet.</p>
                )}
              </div>

              {/* Claims Section */}
              {!detailItem.isReporter &&
                (detailItem.status === 'OPEN' || detailItem.status === 'CLAIMED') && (
                  <form
                    onSubmit={handleSubmitClaim}
                    className="space-y-3 border-t border-slate-100 pt-3"
                  >
                    <FormField
                      id="claim-message"
                      label="Submit Confidential Claim"
                      hint="Private contact details are protected; describe unique identifying details."
                      required
                    >
                      <TextArea
                        id="claim-message"
                        rows={3}
                        value={claimMessage}
                        onChange={(e) => setClaimMessage(e.target.value)}
                        placeholder="Describe serial number, sticker, or exact contents..."
                        required
                      />
                    </FormField>
                    <Button type="submit" size="sm" loading={saving}>
                      Submit Claim Request
                    </Button>
                  </form>
                )}

              {detailItem.claims?.length > 0 && (
                <div className="space-y-2 border-t border-slate-100 pt-3">
                  <p className="text-xs font-semibold text-slate-700 uppercase">
                    Claims ({detailItem.claims.length})
                  </p>
                  {detailItem.claims.map((claim) => (
                    <div
                      key={claim.id}
                      className="space-y-2 rounded-lg border border-slate-200 p-3 text-sm"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-slate-900">{claim.claimant?.name}</span>
                        <Badge tone={claim.status === 'APPROVED' ? 'success' : 'neutral'}>
                          {claim.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-slate-700">{claim.message}</p>
                      {(detailItem.isReporter || detailItem.canModerate) &&
                        claim.status === 'PENDING' && (
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              onClick={() => handleClaimDecision(claim.id, 'APPROVED')}
                            >
                              <Check className="h-3.5 w-3.5" />
                              Approve Claim
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleClaimDecision(claim.id, 'REJECTED')}
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Reject
                            </Button>
                          </div>
                        )}
                      {(detailItem.isReporter || detailItem.canModerate) &&
                        claim.status === 'APPROVED' && (
                          <Button
                            size="sm"
                            onClick={() => handleClaimDecision(claim.id, 'COMPLETED')}
                          >
                            Mark Handover Completed
                          </Button>
                        )}
                    </div>
                  ))}
                </div>
              )}

              {(detailItem.isReporter || detailItem.canModerate) &&
                detailItem.status !== 'RESOLVED' && (
                  <div className="flex justify-end border-t border-slate-100 pt-3">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleResolve(detailItem.id)}
                    >
                      Mark Item Resolved / Returned
                    </Button>
                  </div>
                )}
            </div>
          )}
        </Modal>

        {/* Report Lost / Found Modal */}
        <Modal
          isOpen={reportOpen}
          onClose={() => setReportOpen(false)}
          title="Report Lost or Found Item"
          description="Your personal contact details are never displayed publicly on listings."
        >
          <form onSubmit={handleCreateReport} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField id="lf-type" label="Report Type" required>
                <SelectInput
                  id="lf-type"
                  value={form.type}
                  onChange={(e) => setForm((p) => ({ ...p, type: e.target.value }))}
                >
                  <option value="LOST">Lost Item</option>
                  <option value="FOUND">Found Item</option>
                </SelectInput>
              </FormField>
              <FormField id="lf-category" label="Category" required>
                <TextInput
                  id="lf-category"
                  value={form.category}
                  onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                  required
                />
              </FormField>
            </div>

            <FormField id="lf-title" label="Item Title" required>
              <TextInput
                id="lf-title"
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="Casio FX-991EX Scientific Calculator"
                required
              />
            </FormField>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField id="lf-location" label="Campus Location" required>
                <TextInput
                  id="lf-location"
                  value={form.location}
                  onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))}
                  placeholder="Central Library, 2nd Floor"
                  required
                />
              </FormField>
              <FormField id="lf-date" label="Date" required>
                <TextInput
                  id="lf-date"
                  type="date"
                  value={form.incidentDate}
                  onChange={(e) => setForm((p) => ({ ...p, incidentDate: e.target.value }))}
                  required
                />
              </FormField>
            </div>

            <FormField id="lf-desc" label="Description" required>
              <TextArea
                id="lf-desc"
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                required
              />
            </FormField>

            <FormField id="lf-img" label="Optional Photo (PNG/JPG/WebP)">
              <input
                id="lf-img"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => setForm((p) => ({ ...p, imageFile: e.target.files?.[0] || null }))}
                className="block w-full text-xs text-slate-600 file:mr-2 file:rounded-lg file:border file:border-slate-300 file:bg-white file:px-2.5 file:py-1.5 file:text-xs file:font-medium"
              />
            </FormField>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setReportOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                Publish Listing
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    </AppShell>
  );
}
