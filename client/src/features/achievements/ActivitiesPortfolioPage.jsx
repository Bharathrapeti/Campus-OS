import { useCallback, useEffect, useState } from 'react';
import { Award, CheckCircle2, Eye, EyeOff, History } from 'lucide-react';
import { fetchMyPortfolio, toggleAchievementVisibility } from '../../api/analytics.js';
import { Badge } from '../../components/common/Badge.jsx';
import { Button } from '../../components/common/Button.jsx';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/common/Card.jsx';
import { Tabs } from '../../components/common/Tabs.jsx';
import { Alert } from '../../components/feedback/Alert.jsx';
import { EmptyState } from '../../components/feedback/EmptyState.jsx';
import { CardSkeleton } from '../../components/feedback/Skeleton.jsx';
import { AppShell } from '../../components/layout/AppShell.jsx';

export function ActivitiesPortfolioPage() {
  const [tab, setTab] = useState('achievements');
  const [portfolio, setPortfolio] = useState({
    achievements: [],
    certificates: [],
    activities: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadPortfolio = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchMyPortfolio();
      setPortfolio({
        achievements: data.achievements || [],
        certificates: data.certificates || [],
        activities: data.activities || [],
      });
    } catch (err) {
      setError(err.message || 'Unable to load your campus portfolio.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPortfolio();
  }, [loadPortfolio]);

  async function handleToggleVisibility(item) {
    setError('');
    try {
      await toggleAchievementVisibility(item.id, !item.isPublic);
      await loadPortfolio();
    } catch (err) {
      setError(err.message || 'Could not update visibility.');
    }
  }

  return (
    <AppShell
      title="My Activities & Portfolio"
      breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'My Activities' }]}
    >
      <div className="space-y-5">
        {error && (
          <Alert variant="error" title="Error">
            {error}
          </Alert>
        )}

        <Tabs
          items={[
            { id: 'achievements', label: `Achievements (${portfolio.achievements.length})` },
            { id: 'certificates', label: `Certificates (${portfolio.certificates.length})` },
            { id: 'activities', label: `Activity Timeline (${portfolio.activities.length})` },
          ]}
          activeId={tab}
          onChange={setTab}
          ariaLabel="Portfolio sections"
        />

        {loading ? (
          <div className="grid gap-4 md:grid-cols-2">
            <CardSkeleton />
            <CardSkeleton />
          </div>
        ) : tab === 'achievements' ? (
          portfolio.achievements.length === 0 ? (
            <EmptyState
              icon={Award}
              title="No verified achievements yet"
              description="Attended events, club leadership positions, and faculty-issued awards appear here automatically."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {portfolio.achievements.map((ach) => (
                <Card key={ach.id}>
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex gap-1.5">
                        <Badge tone="success">{ach.verificationStatus}</Badge>
                        <Badge tone="info">{ach.sourceType}</Badge>
                        <Badge tone="neutral">{ach.category}</Badge>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleToggleVisibility(ach)}
                      >
                        {ach.isPublic ? (
                          <>
                            <Eye className="h-3.5 w-3.5" />
                            Public
                          </>
                        ) : (
                          <>
                            <EyeOff className="h-3.5 w-3.5" />
                            Private
                          </>
                        )}
                      </Button>
                    </div>
                    <CardTitle className="mt-2">{ach.title}</CardTitle>
                    <CardDescription>
                      Issued by {ach.issuer?.name} • {new Date(ach.issuedAt).toLocaleDateString()}
                    </CardDescription>
                  </CardHeader>
                  {ach.description && (
                    <CardContent>
                      <p className="text-sm text-slate-600">{ach.description}</p>
                    </CardContent>
                  )}
                </Card>
              ))}
            </div>
          )
        ) : tab === 'certificates' ? (
          portfolio.certificates.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title="No certificates issued yet"
              description="Verified attendance certificates from campus events appear here."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {portfolio.certificates.map((cert) => (
                <Card key={cert.id}>
                  <CardHeader>
                    <Badge tone="success">Verified Certificate</Badge>
                    <CardTitle className="mt-2">{cert.event?.title}</CardTitle>
                    <CardDescription>
                      {cert.event?.venue} • Issued {new Date(cert.issuedAt).toLocaleDateString()}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <p className="font-mono text-xs font-semibold text-emerald-800">
                      {cert.certificateCode}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
          )
        ) : portfolio.activities.length === 0 ? (
          <EmptyState
            icon={History}
            title="No recorded activities yet"
            description="Your verified event check-ins, club memberships, and tracked applications appear here."
          />
        ) : (
          <Card>
            <CardContent className="divide-y divide-slate-100 p-5">
              {portfolio.activities.map((act) => (
                <div
                  key={act.id}
                  className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-900">{act.summary}</p>
                    <p className="text-xs text-slate-500">{act.activityType}</p>
                  </div>
                  <span className="shrink-0 text-xs text-slate-500">
                    {new Date(act.occurredAt).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
