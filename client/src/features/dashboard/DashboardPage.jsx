import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Award,
  Briefcase,
  CalendarDays,
  Megaphone,
  MessageSquareWarning,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { fetchAnnouncements } from '../../api/announcements.js';
import { fetchEvents } from '../../api/events.js';
import { Badge } from '../../components/common/Badge.jsx';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/common/Card.jsx';
import { EmptyState } from '../../components/feedback/EmptyState.jsx';
import { Skeleton } from '../../components/feedback/Skeleton.jsx';
import { AppShell } from '../../components/layout/AppShell.jsx';
import { ROLE_LABELS } from '../../lib/navigation.js';
import { useAuth } from '../auth/useAuth.js';

const ROLE_SUMMARIES = {
  STUDENT: {
    title: 'Student Workspace',
    subtitle:
      'Track announcements, eligible events, club memberships, complaints, and opportunities.',
    quickLinks: [
      {
        label: 'My Profile',
        description: 'View verified student details & skills',
        to: '/profile',
        icon: ShieldCheck,
      },
      {
        label: 'Announcements',
        description: 'Targeted campus notices (Phase 7)',
        to: '/announcements',
        icon: Megaphone,
      },
      {
        label: 'Events & QR',
        description: 'Registrations & check-in passes (Phase 8)',
        to: '/events',
        icon: CalendarDays,
      },
      {
        label: 'Opportunities',
        description: 'Skill-matched internships (Phase 12)',
        to: '/opportunities',
        icon: Briefcase,
      },
    ],
  },
  FACULTY: {
    title: 'Faculty Workspace',
    subtitle:
      'Manage department announcements, supervised events, assigned complaints, and reports.',
    quickLinks: [
      {
        label: 'My Profile',
        description: 'View faculty designation & department',
        to: '/profile',
        icon: ShieldCheck,
      },
      {
        label: 'Announcements',
        description: 'Draft & publish notices (Phase 7)',
        to: '/announcements',
        icon: Megaphone,
      },
      {
        label: 'Assigned Complaints',
        description: 'Review & update assigned cases (Phase 11)',
        to: '/complaints',
        icon: MessageSquareWarning,
      },
      {
        label: 'Events',
        description: 'Create & supervise campus events (Phase 8)',
        to: '/events',
        icon: CalendarDays,
      },
    ],
  },
  CLUB_COORDINATOR: {
    title: 'Club Coordinator Workspace',
    subtitle:
      'Oversee assigned club profiles, membership applications, club events, and QR check-ins.',
    quickLinks: [
      {
        label: 'Club Profile',
        description: 'Manage assigned club details (Phase 9)',
        to: '/clubs',
        icon: Users,
      },
      {
        label: 'Applications',
        description: 'Review student membership requests (Phase 9)',
        to: '/clubs/applications',
        icon: Award,
      },
      {
        label: 'Attendance',
        description: 'Verify venue QR check-ins (Phase 8)',
        to: '/events/attendance',
        icon: CalendarDays,
      },
      {
        label: 'My Profile',
        description: 'Inspect your assigned club scopes',
        to: '/profile',
        icon: ShieldCheck,
      },
    ],
  },
  DEPARTMENT_ADMIN: {
    title: 'Department Administration',
    subtitle:
      'Oversee department verification, event approvals, complaint routing, and scoped analytics.',
    quickLinks: [
      {
        label: 'Users',
        description: 'Verify department members (Phase 6)',
        to: '/admin/users',
        icon: Users,
      },
      {
        label: 'Complaints',
        description: 'Route & resolve dept grievances (Phase 11)',
        to: '/complaints',
        icon: MessageSquareWarning,
      },
      {
        label: 'Events',
        description: 'Approve department events (Phase 8)',
        to: '/events',
        icon: CalendarDays,
      },
      {
        label: 'My Profile',
        description: 'View assigned department scope',
        to: '/profile',
        icon: ShieldCheck,
      },
    ],
  },
  SUPER_ADMIN: {
    title: 'Campus Administration Overview',
    subtitle:
      'Configure departments, user verification, role assignments, approvals, and audit trails.',
    quickLinks: [
      {
        label: 'Users & Roles',
        description: 'Manage campus verification & RBAC (Phase 6)',
        to: '/admin/users',
        icon: Users,
      },
      {
        label: 'Announcements',
        description: 'Approve campus-wide notices (Phase 7)',
        to: '/announcements',
        icon: Megaphone,
      },
      {
        label: 'Complaints',
        description: 'Campus grievance oversight (Phase 11)',
        to: '/complaints',
        icon: MessageSquareWarning,
      },
      {
        label: 'Audit Logs',
        description: 'Review administrative audit trail (Phase 14)',
        to: '/admin/audit-logs',
        icon: ShieldCheck,
      },
    ],
  },
};

export function DashboardPage() {
  const { user, activeRole } = useAuth();
  const summary = ROLE_SUMMARIES[activeRole] || ROLE_SUMMARIES.STUDENT;
  const [recentAnnouncements, setRecentAnnouncements] = useState([]);
  const [loadingAnnouncements, setLoadingAnnouncements] = useState(true);
  const [upcomingEvents, setUpcomingEvents] = useState([]);
  const [loadingEvents, setLoadingEvents] = useState(true);

  useEffect(() => {
    let active = true;
    fetchAnnouncements({ scope: 'feed', limit: 3 })
      .then((data) => {
        if (active) setRecentAnnouncements(data.items || []);
      })
      .catch(() => {
        if (active) setRecentAnnouncements([]);
      })
      .finally(() => {
        if (active) setLoadingAnnouncements(false);
      });

    fetchEvents({ scope: 'discover', upcomingOnly: true, limit: 3 })
      .then((data) => {
        if (active) setUpcomingEvents(data.items || []);
      })
      .catch(() => {
        if (active) setUpcomingEvents([]);
      })
      .finally(() => {
        if (active) setLoadingEvents(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <AppShell title={summary.title} breadcrumbs={[{ label: 'CampusOS' }, { label: summary.title }]}>
      <div className="space-y-6">
        {/* Welcome Banner */}
        <Card className="overflow-hidden">
          <div className="border-l-4 border-[#15803D] p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="success">{ROLE_LABELS[activeRole] || activeRole}</Badge>
                  <Badge tone="neutral">
                    {user?.hasCompletedOnboarding ? 'Profile Onboarded' : 'Profile Incomplete'}
                  </Badge>
                </div>
                <h2 className="mt-2.5 text-xl font-semibold text-slate-900">
                  Welcome back, {user?.name}
                </h2>
                <p className="mt-1 text-sm text-slate-600">{summary.subtitle}</p>
              </div>
              <Link
                to="/profile"
                className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                View My Profile
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </Card>

        {/* Quick Actions Grid */}
        <div>
          <h3 className="mb-3 text-sm font-semibold tracking-wide text-slate-700 uppercase">
            Role Quick Actions
          </h3>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {summary.quickLinks.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.label}
                  to={item.to}
                  className="group rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition-colors hover:border-emerald-600/50 hover:bg-emerald-50/20"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-800">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <ArrowUpRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-emerald-700" />
                  </div>
                  <p className="mt-3 text-sm font-semibold text-slate-900">{item.label}</p>
                  <p className="mt-1 text-xs text-slate-600">{item.description}</p>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Live Data Empty States (No fake/mocked counts) */}
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle>Campus Announcements</CardTitle>
                <CardDescription>
                  Targeted updates scoped to your department and role
                </CardDescription>
              </div>
              <Link
                to="/announcements"
                className="text-xs font-medium text-emerald-700 hover:underline"
              >
                View all
              </Link>
            </CardHeader>
            <CardContent>
              {loadingAnnouncements ? (
                <div className="space-y-3">
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                </div>
              ) : recentAnnouncements.length === 0 ? (
                <EmptyState
                  icon={Megaphone}
                  title="No announcements yet"
                  description="Published announcements targeted to your department, year, or clubs will appear here."
                />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {recentAnnouncements.map((ann) => (
                    <li key={ann.id} className="py-3 first:pt-0 last:pb-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-slate-900">{ann.title}</p>
                        <Badge tone={ann.priority === 'URGENT' ? 'danger' : 'success'}>
                          {ann.priority}
                        </Badge>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-600">{ann.body}</p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle>Upcoming Events & Registrations</CardTitle>
                <CardDescription>Eligible events and verified QR attendance passes</CardDescription>
              </div>
              <Link to="/events" className="text-xs font-medium text-emerald-700 hover:underline">
                Browse events
              </Link>
            </CardHeader>
            <CardContent>
              {loadingEvents ? (
                <div className="space-y-3">
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                </div>
              ) : upcomingEvents.length === 0 ? (
                <EmptyState
                  icon={CalendarDays}
                  title="No upcoming events"
                  description="Published campus and club events open for registration will appear here."
                />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {upcomingEvents.map((ev) => (
                    <li key={ev.id} className="py-3 first:pt-0 last:pb-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-slate-900">{ev.title}</p>
                        <Badge tone={ev.myRegistration ? 'success' : 'neutral'}>
                          {ev.myRegistration
                            ? ev.myRegistration.status
                            : `${ev.remainingCapacity} left`}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        {ev.venue} • {new Date(ev.startAt).toLocaleDateString()}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
