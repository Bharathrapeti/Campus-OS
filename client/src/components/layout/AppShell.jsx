import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  ChevronDown,
  ChevronRight,
  LogOut,
  Menu,
  ShieldCheck,
  UserCircle2,
  X,
} from 'lucide-react';
import { Badge } from '../common/Badge.jsx';
import { useAuth } from '../../features/auth/useAuth.js';
import { useNotifications } from '../../features/notifications/useNotifications.js';
import { getNavigationForRole, ROLE_LABELS } from '../../lib/navigation.js';

function SidebarContent({ navItems, activeRole, onRoleChange, roles, onNavigate }) {
  return (
    <div className="flex h-full flex-col bg-[#11422C] text-white">
      <div className="flex items-center gap-3 border-b border-white/10 px-5 py-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-400/20 ring-1 ring-emerald-300/40">
          <ShieldCheck className="h-5 w-5 text-emerald-200" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="text-base font-semibold tracking-tight">CampusOS</p>
          <p className="truncate text-xs text-emerald-200/80">Smart Campus Platform</p>
        </div>
      </div>

      {roles.length > 1 && (
        <div className="border-b border-white/10 px-4 py-3">
          <label
            htmlFor="campusos-role-switcher"
            className="block text-[11px] font-medium tracking-wider text-emerald-200/80 uppercase"
          >
            Workspace View
          </label>
          <select
            id="campusos-role-switcher"
            value={activeRole}
            onChange={(e) => onRoleChange(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#0C3120] px-2.5 py-1.5 text-xs font-medium text-white focus:border-emerald-300 focus:outline-none"
          >
            {roles.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role] || role}
              </option>
            ))}
          </select>
        </div>
      )}

      <nav aria-label="Primary navigation" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={`${item.to}-${item.label}`}
              to={item.to}
              onClick={onNavigate}
              className={({ isActive }) =>
                `flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#19593C] text-white shadow-xs'
                    : 'text-emerald-100/80 hover:bg-white/5 hover:text-white'
                }`
              }
            >
              <span className="flex items-center gap-3 truncate">
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.status !== 'ready' && (
                <span className="ml-2 shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-emerald-100/80 uppercase">
                  Soon
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-white/10 px-4 py-3 text-xs text-emerald-100/80">
        <p className="font-medium text-white">{ROLE_LABELS[activeRole] || activeRole}</p>
        <p className="mt-0.5 text-[11px] text-emerald-200/75">Role-scoped backend enforcement</p>
      </div>
    </div>
  );
}

export function AppShell({ title, breadcrumbs = [], children }) {
  const { user, activeRole, setActiveRole, logout } = useAuth();
  const { unreadCount } = useNotifications();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const roles = user?.roles || ['STUDENT'];
  const navItems = getNavigationForRole(activeRole);

  useEffect(() => {
    setMobileNavOpen(false);
    setProfileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    function handleEscape(event) {
      if (event.key === 'Escape') {
        setMobileNavOpen(false);
        setProfileMenuOpen(false);
      }
    }
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, []);

  async function handleSignOut() {
    await logout();
    navigate('/login');
  }

  return (
    <div className="flex min-h-screen bg-[#F5F7F6] text-slate-900">
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden w-64 shrink-0 md:block">
        <div className="sticky top-0 h-screen">
          <SidebarContent
            navItems={navItems}
            activeRole={activeRole}
            onRoleChange={setActiveRole}
            roles={roles}
          />
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 flex md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div className="fixed inset-0 bg-slate-950/50" onClick={() => setMobileNavOpen(false)} />
          <div className="relative z-10 flex w-72 max-w-[85vw] flex-col">
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation menu"
              className="absolute top-3.5 right-3 z-20 rounded-lg p-1.5 text-emerald-100 hover:bg-white/10"
            >
              <X className="h-5 w-5" />
            </button>
            <SidebarContent
              navItems={navItems}
              activeRole={activeRole}
              onRoleChange={setActiveRole}
              roles={roles}
              onNavigate={() => setMobileNavOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="cursor-pointer rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="min-w-0">
              {breadcrumbs.length > 0 && (
                <nav
                  aria-label="Breadcrumb"
                  className="hidden items-center gap-1 text-xs text-slate-500 sm:flex"
                >
                  {breadcrumbs.map((crumb, idx) => (
                    <span key={crumb.label} className="flex items-center gap-1">
                      {idx > 0 && <ChevronRight className="h-3 w-3 text-slate-400" />}
                      {crumb.to ? (
                        <Link to={crumb.to} className="hover:text-emerald-700">
                          {crumb.label}
                        </Link>
                      ) : (
                        <span className="font-medium text-slate-700">{crumb.label}</span>
                      )}
                    </span>
                  ))}
                </nav>
              )}
              <h1 className="truncate text-base font-semibold text-slate-900 sm:text-lg">
                {title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <Badge
              tone={user?.accountStatus === 'ACTIVE' ? 'success' : 'warning'}
              className="hidden sm:inline-flex"
            >
              {user?.accountStatus === 'ACTIVE' ? 'Verified' : 'Pending Verification'}
            </Badge>

            <Link
              to="/notifications"
              aria-label="Notifications"
              className="relative rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-700 px-1 text-[10px] font-bold text-white">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </Link>

            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((open) => !open)}
                aria-expanded={profileMenuOpen}
                aria-haspopup="menu"
                className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-100 text-xs font-semibold text-emerald-800">
                  {user?.name?.charAt(0)?.toUpperCase() || 'U'}
                </span>
                <span className="hidden max-w-32 truncate sm:inline">{user?.name}</span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>

              {profileMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg"
                >
                  <div className="border-b border-slate-100 px-3.5 py-2">
                    <p className="truncate text-sm font-semibold text-slate-900">{user?.name}</p>
                    <p className="truncate text-xs text-slate-500">{user?.email}</p>
                  </div>
                  <Link
                    role="menuitem"
                    to="/profile"
                    className="flex items-center gap-2 px-3.5 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    <UserCircle2 className="h-4 w-4 text-slate-400" />
                    My Profile
                  </Link>
                  <button
                    role="menuitem"
                    type="button"
                    onClick={handleSignOut}
                    className="flex w-full cursor-pointer items-center gap-2 px-3.5 py-2 text-left text-sm text-rose-700 hover:bg-rose-50"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
