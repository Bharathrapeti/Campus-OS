import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { CardSkeleton } from '../components/feedback/Skeleton.jsx';
import { AuthProvider } from '../features/auth/AuthContext.jsx';
import { useAuth } from '../features/auth/useAuth.js';
import { AuthPage } from '../features/auth/AuthPage.jsx';
import { OnboardingPage } from '../features/auth/OnboardingPage.jsx';
import { PendingVerificationPage } from '../features/auth/PendingVerificationPage.jsx';
import { DashboardPage } from '../features/dashboard/DashboardPage.jsx';
import { NotificationProvider } from '../features/notifications/NotificationContext.jsx';

const ActivitiesPortfolioPage = lazy(() =>
  import('../features/achievements/ActivitiesPortfolioPage.jsx').then((m) => ({
    default: m.ActivitiesPortfolioPage,
  }))
);
const AuditLogsPage = lazy(() =>
  import('../features/admin/AuditLogsPage.jsx').then((m) => ({ default: m.AuditLogsPage }))
);
const DepartmentsAdminPage = lazy(() =>
  import('../features/admin/DepartmentsAdminPage.jsx').then((m) => ({
    default: m.DepartmentsAdminPage,
  }))
);
const PlatformSettingsPage = lazy(() =>
  import('../features/admin/PlatformSettingsPage.jsx').then((m) => ({
    default: m.PlatformSettingsPage,
  }))
);
const ReportsAnalyticsPage = lazy(() =>
  import('../features/admin/ReportsAnalyticsPage.jsx').then((m) => ({
    default: m.ReportsAnalyticsPage,
  }))
);
const StudentsDirectoryPage = lazy(() =>
  import('../features/admin/StudentsDirectoryPage.jsx').then((m) => ({
    default: m.StudentsDirectoryPage,
  }))
);
const UsersAdminPage = lazy(() =>
  import('../features/admin/UsersAdminPage.jsx').then((m) => ({ default: m.UsersAdminPage }))
);
const AnnouncementsPage = lazy(() =>
  import('../features/announcements/AnnouncementsPage.jsx').then((m) => ({
    default: m.AnnouncementsPage,
  }))
);
const ClubsPage = lazy(() =>
  import('../features/clubs/ClubsPage.jsx').then((m) => ({ default: m.ClubsPage }))
);
const ComplaintsPage = lazy(() =>
  import('../features/complaints/ComplaintsPage.jsx').then((m) => ({ default: m.ComplaintsPage }))
);
const EventsPage = lazy(() =>
  import('../features/events/EventsPage.jsx').then((m) => ({ default: m.EventsPage }))
);
const LostFoundPage = lazy(() =>
  import('../features/lost-found/LostFoundPage.jsx').then((m) => ({ default: m.LostFoundPage }))
);
const NotificationsPage = lazy(() =>
  import('../features/notifications/NotificationsPage.jsx').then((m) => ({
    default: m.NotificationsPage,
  }))
);
const OpportunitiesPage = lazy(() =>
  import('../features/opportunities/OpportunitiesPage.jsx').then((m) => ({
    default: m.OpportunitiesPage,
  }))
);
const ProfilePage = lazy(() =>
  import('../features/profile/ProfilePage.jsx').then((m) => ({ default: m.ProfilePage }))
);

function FullPageLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F5F7F6] p-6">
      <div className="w-full max-w-md space-y-4">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    </div>
  );
}

function PublicOnlyRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <FullPageLoader />;
  if (user) {
    if (!user.hasCompletedOnboarding) return <Navigate to="/onboarding" replace />;
    if (user.accountStatus === 'PENDING_VERIFICATION') {
      return <Navigate to="/pending-verification" replace />;
    }
    return <Navigate to="/dashboard" replace />;
  }
  return children;
}

function AuthenticatedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <FullPageLoader />;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function VerifiedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <FullPageLoader />;
  if (!user) return <Navigate to="/login" replace />;
  if (!user.hasCompletedOnboarding) return <Navigate to="/onboarding" replace />;
  if (user.accountStatus !== 'ACTIVE') return <Navigate to="/pending-verification" replace />;
  return children;
}

export function AppRoutes() {
  return (
    <Suspense fallback={<FullPageLoader />}>
      <Routes>
        <Route
          path="/login"
          element={
            <PublicOnlyRoute>
              <AuthPage />
            </PublicOnlyRoute>
          }
        />
        <Route
          path="/onboarding"
          element={
            <AuthenticatedRoute>
              <OnboardingPage />
            </AuthenticatedRoute>
          }
        />
        <Route
          path="/pending-verification"
          element={
            <AuthenticatedRoute>
              <PendingVerificationPage />
            </AuthenticatedRoute>
          }
        />
        <Route
          path="/dashboard"
          element={
            <VerifiedRoute>
              <DashboardPage />
            </VerifiedRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <VerifiedRoute>
              <ProfilePage />
            </VerifiedRoute>
          }
        />
        <Route
          path="/announcements"
          element={
            <VerifiedRoute>
              <AnnouncementsPage />
            </VerifiedRoute>
          }
        />
        <Route
          path="/events"
          element={
            <VerifiedRoute>
              <EventsPage />
            </VerifiedRoute>
          }
        />
        <Route
          path="/events/attendance"
          element={
            <VerifiedRoute>
              <EventsPage defaultTab="mine" />
            </VerifiedRoute>
          }
        />
        <Route
          path="/clubs"
          element={
            <VerifiedRoute>
              <ClubsPage />
            </VerifiedRoute>
          }
        />
        <Route
          path="/clubs/members"
          element={
            <VerifiedRoute>
              <ClubsPage defaultTab="mine" />
            </VerifiedRoute>
          }
        />
        <Route
          path="/clubs/applications"
          element={
            <VerifiedRoute>
              <ClubsPage defaultTab="mine" />
            </VerifiedRoute>
          }
        />
        <Route
          path="/lost-found"
          element={
            <VerifiedRoute>
              <LostFoundPage />
            </VerifiedRoute>
          }
        />
        <Route
          path="/complaints"
          element={
            <VerifiedRoute>
              <ComplaintsPage />
            </VerifiedRoute>
          }
        />
        <Route
          path="/opportunities"
          element={
            <VerifiedRoute>
              <OpportunitiesPage />
            </VerifiedRoute>
          }
        />
        <Route
          path="/notifications"
          element={
            <VerifiedRoute>
              <NotificationsPage />
            </VerifiedRoute>
          }
        />
        <Route
          path="/activities"
          element={
            <VerifiedRoute>
              <ActivitiesPortfolioPage />
            </VerifiedRoute>
          }
        />
        <Route
          path="/students"
          element={
            <VerifiedRoute>
              <StudentsDirectoryPage />
            </VerifiedRoute>
          }
        />
        <Route
          path="/reports"
          element={
            <VerifiedRoute>
              <ReportsAnalyticsPage />
            </VerifiedRoute>
          }
        />
        <Route
          path="/admin/users"
          element={
            <VerifiedRoute>
              <UsersAdminPage />
            </VerifiedRoute>
          }
        />
        <Route
          path="/admin/departments"
          element={
            <VerifiedRoute>
              <DepartmentsAdminPage />
            </VerifiedRoute>
          }
        />
        <Route
          path="/admin/audit-logs"
          element={
            <VerifiedRoute>
              <AuditLogsPage />
            </VerifiedRoute>
          }
        />
        <Route
          path="/admin/settings"
          element={
            <VerifiedRoute>
              <PlatformSettingsPage />
            </VerifiedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </Suspense>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <NotificationProvider>
          <AppRoutes />
        </NotificationProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
