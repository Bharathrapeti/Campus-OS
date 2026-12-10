import { useCallback, useEffect, useState } from 'react';
import { Bell, Check, CheckCheck, Settings2 } from 'lucide-react';
import {
  fetchNotificationPreferences,
  fetchNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  updateNotificationPreferences,
} from '../../api/notifications.js';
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
import { useNotifications } from './useNotifications.js';

const PREF_LABELS = [
  { key: 'inAppEnabled', label: 'In-app notifications' },
  { key: 'emailEnabled', label: 'Email notifications (when email provider is active)' },
  { key: 'announcementAlerts', label: 'Targeted announcement alerts' },
  { key: 'eventReminders', label: 'Event registrations & waitlist promotions' },
  { key: 'complaintUpdates', label: 'Complaint assignments & status updates' },
  { key: 'opportunityAlerts', label: 'Opportunity updates' },
];

export function NotificationsPage() {
  const { connected, decrementUnread, clearUnread } = useNotifications();
  const [tab, setTab] = useState('all');
  const [items, setItems] = useState([]);
  const [preferences, setPreferences] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [listData, prefData] = await Promise.all([
        fetchNotifications({ unreadOnly: tab === 'unread' ? true : undefined }),
        fetchNotificationPreferences(),
      ]);
      setItems(listData.items || []);
      setPreferences(prefData.preferences);
    } catch (err) {
      setError(err.message || 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  async function handleMarkRead(id) {
    setError('');
    try {
      await markNotificationAsRead(id);
      decrementUnread();
      await loadNotifications();
    } catch (err) {
      setError(err.message || 'Could not mark notification as read.');
    }
  }

  async function handleMarkAllRead() {
    setError('');
    setSuccessMsg('');
    try {
      await markAllNotificationsAsRead();
      clearUnread();
      setSuccessMsg('All notifications marked as read.');
      await loadNotifications();
    } catch (err) {
      setError(err.message || 'Could not mark notifications as read.');
    }
  }

  async function handleTogglePreference(key) {
    if (!preferences) return;
    setError('');
    setSuccessMsg('');
    try {
      const res = await updateNotificationPreferences({ [key]: !preferences[key] });
      setPreferences(res.preferences);
      setSuccessMsg('Notification preferences updated.');
    } catch (err) {
      setError(err.message || 'Could not update preferences.');
    }
  }

  return (
    <AppShell
      title="Notifications"
      breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Notifications' }]}
    >
      <div className="space-y-6">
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

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Tabs
              items={[
                { id: 'all', label: 'All History' },
                { id: 'unread', label: 'Unread' },
              ]}
              activeId={tab}
              onChange={setTab}
              ariaLabel="Notification filter"
            />
            <Badge tone={connected ? 'success' : 'neutral'}>
              {connected ? 'Live Socket Connected' : 'Polling / Offline'}
            </Badge>
          </div>

          <Button variant="outline" size="sm" onClick={handleMarkAllRead}>
            <CheckCheck className="h-4 w-4" />
            Mark All Read
          </Button>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-3 lg:col-span-2">
            {loading ? (
              <div className="space-y-3">
                <CardSkeleton />
                <CardSkeleton />
              </div>
            ) : items.length === 0 ? (
              <EmptyState
                icon={Bell}
                title={tab === 'unread' ? 'No unread notifications' : 'No notifications yet'}
                description="Targeted announcements, event confirmations, club decisions, and complaint updates appear here."
              />
            ) : (
              items.map((item) => (
                <Card
                  key={item.id}
                  className={item.isRead ? 'opacity-80' : 'border-emerald-600/40 bg-emerald-50/15'}
                >
                  <CardContent className="flex items-start justify-between gap-4 p-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={item.isRead ? 'neutral' : 'success'}>
                          {item.isRead ? 'Read' : 'Unread'}
                        </Badge>
                        <span className="text-xs text-slate-500">
                          {new Date(item.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm font-semibold text-slate-900">{item.title}</p>
                      <p className="mt-0.5 text-sm text-slate-600">{item.body}</p>
                    </div>

                    {!item.isRead && (
                      <Button size="sm" variant="outline" onClick={() => handleMarkRead(item.id)}>
                        <Check className="h-3.5 w-3.5" />
                        Mark Read
                      </Button>
                    )}
                  </CardContent>
                </Card>
              ))
            )}
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Settings2 className="h-4 w-4 text-emerald-700" />
                Delivery Preferences
              </CardTitle>
              <CardDescription>Control which campus alerts reach your feed.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {preferences ? (
                PREF_LABELS.map((pref) => (
                  <label
                    key={pref.key}
                    className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-slate-100 p-2.5 text-sm hover:bg-slate-50"
                  >
                    <span className="text-slate-700">{pref.label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(preferences[pref.key])}
                      onChange={() => handleTogglePreference(pref.key)}
                      className="h-4 w-4 accent-[#15803D]"
                    />
                  </label>
                ))
              ) : (
                <CardSkeleton />
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
