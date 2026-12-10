import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, RefreshCw, ShieldCheck } from 'lucide-react';
import { Badge } from '../../components/common/Badge.jsx';
import { Button } from '../../components/common/Button.jsx';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/common/Card.jsx';
import { Alert } from '../../components/feedback/Alert.jsx';
import { useAuth } from './useAuth.js';

export function PendingVerificationPage() {
  const { user, refreshUser, logout } = useAuth();
  const [checking, setChecking] = useState(false);

  async function handleRefreshStatus() {
    setChecking(true);
    try {
      await refreshUser();
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F5F7F6] px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-xl space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#11422C] text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <span className="text-base font-semibold text-slate-900">CampusOS</span>
          </div>
          <Button variant="ghost" size="sm" onClick={logout}>
            Sign Out
          </Button>
        </div>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>Account verification pending</CardTitle>
              <Badge tone="warning">Pending Verification</Badge>
            </div>
            <CardDescription>
              Your profile has been recorded for {user?.email}. An authorized department or platform
              administrator must approve your enrollment before campus modules unlock.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Alert variant="info" title="Why verification is required">
              Email credentials alone do not verify active college enrollment or faculty status.
              Access to announcements, events, clubs, and complaints is enforced server-side once
              your account is marked Active.
            </Alert>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button onClick={handleRefreshStatus} loading={checking}>
                <RefreshCw className="h-4 w-4" />
                Check Verification Status
              </Button>
              <Link
                to="/onboarding"
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <Clock className="h-4 w-4" />
                Update Onboarding Profile
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
