import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { fetchPlatformSettings } from '../../api/analytics.js';
import { Badge } from '../../components/common/Badge.jsx';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/common/Card.jsx';
import { Alert } from '../../components/feedback/Alert.jsx';
import { CardSkeleton } from '../../components/feedback/Skeleton.jsx';
import { AppShell } from '../../components/layout/AppShell.jsx';

export function PlatformSettingsPage() {
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchPlatformSettings()
      .then((data) => setSettings(data.settings))
      .catch((err) => setError(err.message || 'Unable to load platform settings.'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShell
      title="Platform Settings"
      breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Settings' }]}
    >
      <div className="space-y-5">
        {error && (
          <Alert variant="error" title="Restricted">
            {error}
          </Alert>
        )}

        {loading ? (
          <CardSkeleton />
        ) : (
          settings && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-emerald-700" />
                  Runtime Security & Governance Configuration
                </CardTitle>
                <CardDescription>
                  Server-enforced environment settings (secrets and credentials are never exposed).
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3.5">
                  <p className="text-xs text-slate-500">Environment</p>
                  <p className="mt-1 font-semibold text-slate-900">{settings.environment}</p>
                </div>
                <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3.5">
                  <p className="text-xs text-slate-500">File Storage Driver</p>
                  <p className="mt-1 font-semibold text-slate-900">{settings.storageDriver}</p>
                </div>
                <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3.5">
                  <p className="text-xs text-slate-500">Google OAuth</p>
                  <Badge
                    tone={settings.googleOAuthConfigured ? 'success' : 'warning'}
                    className="mt-1"
                  >
                    {settings.googleOAuthConfigured ? 'Configured' : 'Not Configured'}
                  </Badge>
                </div>
                <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3.5">
                  <p className="text-xs text-slate-500">Verification Policy</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {settings.verificationPolicy}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3.5">
                  <p className="text-xs text-slate-500">Access / Refresh TTL</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {settings.accessTokenTtl} / {settings.refreshTokenTtlDays}d
                  </p>
                </div>
              </CardContent>
            </Card>
          )
        )}
      </div>
    </AppShell>
  );
}
