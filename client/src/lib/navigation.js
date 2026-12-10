import {
  Award,
  Bell,
  Briefcase,
  Building2,
  CalendarDays,
  ClipboardCheck,
  Compass,
  FileBarChart2,
  LayoutDashboard,
  Megaphone,
  MessageSquareWarning,
  ScrollText,
  Settings,
  UserCircle2,
  UserPlus,
  Users,
} from 'lucide-react';

export const ROLE_LABELS = {
  STUDENT: 'Student',
  FACULTY: 'Faculty',
  CLUB_COORDINATOR: 'Club Coordinator',
  DEPARTMENT_ADMIN: 'Department Admin',
  SUPER_ADMIN: 'Super Admin',
};

const ROLE_MENUS = {
  STUDENT: [
    { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard, status: 'ready' },
    { label: 'Announcements', to: '/announcements', icon: Megaphone, status: 'phase-7' },
    { label: 'Events', to: '/events', icon: CalendarDays, status: 'phase-8' },
    { label: 'Clubs', to: '/clubs', icon: Users, status: 'phase-9' },
    { label: 'Lost & Found', to: '/lost-found', icon: Compass, status: 'phase-10' },
    { label: 'Complaints', to: '/complaints', icon: MessageSquareWarning, status: 'phase-11' },
    { label: 'Opportunities', to: '/opportunities', icon: Briefcase, status: 'phase-12' },
    { label: 'My Activities', to: '/activities', icon: Award, status: 'phase-14' },
    { label: 'My Profile', to: '/profile', icon: UserCircle2, status: 'ready' },
    { label: 'Notifications', to: '/notifications', icon: Bell, status: 'phase-13' },
  ],
  FACULTY: [
    { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard, status: 'ready' },
    { label: 'Announcements', to: '/announcements', icon: Megaphone, status: 'phase-7' },
    { label: 'Events', to: '/events', icon: CalendarDays, status: 'phase-8' },
    { label: 'Students', to: '/students', icon: Users, status: 'phase-6' },
    { label: 'Opportunities', to: '/opportunities', icon: Briefcase, status: 'phase-12' },
    {
      label: 'Assigned Complaints',
      to: '/complaints',
      icon: MessageSquareWarning,
      status: 'phase-11',
    },
    { label: 'Reports', to: '/reports', icon: FileBarChart2, status: 'phase-14' },
    { label: 'Profile', to: '/profile', icon: UserCircle2, status: 'ready' },
  ],
  CLUB_COORDINATOR: [
    { label: 'Club Dashboard', to: '/dashboard', icon: LayoutDashboard, status: 'ready' },
    { label: 'Club Profile', to: '/clubs', icon: Users, status: 'phase-9' },
    { label: 'Members', to: '/clubs/members', icon: Users, status: 'phase-9' },
    { label: 'Applications', to: '/clubs/applications', icon: UserPlus, status: 'phase-9' },
    { label: 'Events', to: '/events', icon: CalendarDays, status: 'phase-8' },
    { label: 'Announcements', to: '/announcements', icon: Megaphone, status: 'phase-7' },
    { label: 'Attendance', to: '/events/attendance', icon: ClipboardCheck, status: 'phase-8' },
    { label: 'Reports', to: '/reports', icon: FileBarChart2, status: 'phase-14' },
  ],
  DEPARTMENT_ADMIN: [
    { label: 'Overview', to: '/dashboard', icon: LayoutDashboard, status: 'ready' },
    { label: 'Users', to: '/admin/users', icon: Users, status: 'phase-6' },
    { label: 'Departments', to: '/admin/departments', icon: Building2, status: 'phase-6' },
    { label: 'Clubs', to: '/clubs', icon: Users, status: 'phase-9' },
    { label: 'Events', to: '/events', icon: CalendarDays, status: 'phase-8' },
    { label: 'Announcements', to: '/announcements', icon: Megaphone, status: 'phase-7' },
    { label: 'Complaints', to: '/complaints', icon: MessageSquareWarning, status: 'phase-11' },
    { label: 'Opportunities', to: '/opportunities', icon: Briefcase, status: 'phase-12' },
    { label: 'Reports', to: '/reports', icon: FileBarChart2, status: 'phase-14' },
    { label: 'Profile', to: '/profile', icon: UserCircle2, status: 'ready' },
  ],
  SUPER_ADMIN: [
    { label: 'Overview', to: '/dashboard', icon: LayoutDashboard, status: 'ready' },
    { label: 'Users', to: '/admin/users', icon: Users, status: 'phase-6' },
    { label: 'Departments', to: '/admin/departments', icon: Building2, status: 'phase-6' },
    { label: 'Clubs', to: '/clubs', icon: Users, status: 'phase-9' },
    { label: 'Events', to: '/events', icon: CalendarDays, status: 'phase-8' },
    { label: 'Announcements', to: '/announcements', icon: Megaphone, status: 'phase-7' },
    { label: 'Complaints', to: '/complaints', icon: MessageSquareWarning, status: 'phase-11' },
    { label: 'Opportunities', to: '/opportunities', icon: Briefcase, status: 'phase-12' },
    { label: 'Reports', to: '/reports', icon: FileBarChart2, status: 'phase-14' },
    { label: 'Audit Logs', to: '/admin/audit-logs', icon: ScrollText, status: 'phase-14' },
    { label: 'Settings', to: '/admin/settings', icon: Settings, status: 'phase-14' },
  ],
};

export function getNavigationForRole(roleName) {
  return ROLE_MENUS[roleName] || ROLE_MENUS.STUDENT;
}

export function getDefaultRole(roles = []) {
  const priority = ['SUPER_ADMIN', 'DEPARTMENT_ADMIN', 'CLUB_COORDINATOR', 'FACULTY', 'STUDENT'];
  for (const role of priority) {
    if (roles.includes(role)) return role;
  }
  return 'STUDENT';
}
