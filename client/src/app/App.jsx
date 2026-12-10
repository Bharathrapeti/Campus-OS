import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { CardSkeleton } from '../components/feedback/Skeleton.jsx';
import { DepartmentsAdminPage } from '../features/admin/DepartmentsAdminPage.jsx';
import { StudentsDirectoryPage } from '../features/admin/StudentsDirectoryPage.jsx';
import { UsersAdminPage } from '../features/admin/UsersAdminPage.jsx';
import { AnnouncementsPage } from '../features/announcements/AnnouncementsPage.jsx';
import { AuthProvider } from '../features/auth/AuthContext.jsx';
import { useAuth } from '../features/auth/useAuth.js';
import { AuthPage } from '../features/auth/AuthPage.jsx';
import { OnboardingPage } from '../features/auth/OnboardingPage.jsx';
import { PendingVerificationPage } from '../features/auth/PendingVerificationPage.jsx';
import { DashboardPage } from '../features/dashboard/DashboardPage.jsx';
import { ModulePlaceholderPage } from '../features/dashboard/ModulePlaceholderPage.jsx';
import { EventsPage } from '../features/events/EventsPage.jsx';
import { ProfilePage } from '../features/profile/ProfilePage.jsx';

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
            <ModulePlaceholderPage
              title="Clubs"
              phase="Phase 9"
              description="Student clubs, membership applications, and coordinator management."
            />
          </VerifiedRoute>
        }
      />
      <Route
        path="/clubs/members"
        element={
          <VerifiedRoute>
            <ModulePlaceholderPage
              title="Club Members"
              phase="Phase 9"
              description="Manage active members and club positions."
            />
          </VerifiedRoute>
        }
      />
      <Route
        path="/clubs/applications"
        element={
          <VerifiedRoute>
            <ModulePlaceholderPage
              title="Club Applications"
              phase="Phase 9"
              description="Review pending membership applications for your assigned club."
            />
          </VerifiedRoute>
        }
      />
      <Route
        path="/lost-found"
        element={
          <VerifiedRoute>
            <ModulePlaceholderPage
              title="Lost & Found"
              phase="Phase 10"
              description="Report lost or found belongings, review match suggestions, and resolve claims."
            />
          </VerifiedRoute>
        }
      />
      <Route
        path="/complaints"
        element={
          <VerifiedRoute>
            <ModulePlaceholderPage
              title="Complaints & Grievances"
              phase="Phase 11"
              description="Submit, track, assign, and resolve confidential campus grievances."
            />
          </VerifiedRoute>
        }
      />
      <Route
        path="/opportunities"
        element={
          <VerifiedRoute>
            <ModulePlaceholderPage
              title="Opportunities"
              phase="Phase 12"
              description="Internships, hackathons, scholarships, and explainable skill recommendations."
            />
          </VerifiedRoute>
        }
      />
      <Route
        path="/notifications"
        element={
          <VerifiedRoute>
            <ModulePlaceholderPage
              title="Notifications"
              phase="Phase 13"
              description="Real-time Socket.IO alerts, notification history, and delivery preferences."
            />
          </VerifiedRoute>
        }
      />
      <Route
        path="/activities"
        element={
          <VerifiedRoute>
            <ModulePlaceholderPage
              title="My Activities & Portfolio"
              phase="Phase 14"
              description="Verified campus participation, positions, and certificates."
            />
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
            <ModulePlaceholderPage
              title="Reports & Analytics"
              phase="Phase 14"
              description="Role-scoped participation, attendance, and resolution metrics."
            />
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
            <ModulePlaceholderPage
              title="Audit Logs"
              phase="Phase 14"
              description="Immutable record of sensitive administrative and security actions."
            />
          </VerifiedRoute>
        }
      />
      <Route
        path="/admin/settings"
        element={
          <VerifiedRoute>
            <ModulePlaceholderPage
              title="Platform Settings"
              phase="Phase 14"
              description="Configure college verification and retention settings."
            />
          </VerifiedRoute>
        }
      />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
