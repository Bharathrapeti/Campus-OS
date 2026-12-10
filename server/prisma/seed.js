import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const ROLES = [
  { name: 'STUDENT', description: 'Enrolled student with access to campus modules and own records' },
  { name: 'FACULTY', description: 'Faculty member scoped to assigned department and courses' },
  {
    name: 'CLUB_COORDINATOR',
    description: 'Student or staff coordinator scoped to assigned club(s)',
  },
  {
    name: 'DEPARTMENT_ADMIN',
    description: 'Department administrator scoped to assigned department',
  },
  { name: 'SUPER_ADMIN', description: 'Campus-wide platform administrator' },
];

const PERMISSIONS = [
  { code: 'PROFILE_READ_SELF', description: 'Read own profile' },
  { code: 'PROFILE_UPDATE_SELF', description: 'Update permitted own profile fields' },
  { code: 'ANNOUNCEMENT_READ', description: 'Read targeted published announcements' },
  { code: 'ANNOUNCEMENT_CREATE', description: 'Draft and submit announcements' },
  { code: 'ANNOUNCEMENT_APPROVE', description: 'Approve or reject announcements' },
  { code: 'ANNOUNCEMENT_PUBLISH', description: 'Publish approved announcements' },
  { code: 'EVENT_READ', description: 'Discover eligible events' },
  { code: 'EVENT_CREATE', description: 'Create events' },
  { code: 'EVENT_APPROVE', description: 'Approve or reject events' },
  { code: 'EVENT_REGISTER', description: 'Register for eligible events' },
  { code: 'EVENT_CHECKIN', description: 'Scan QR check-in tokens for authorized events' },
  { code: 'EVENT_CERTIFICATE_ISSUE', description: 'Issue certificates for attended events' },
  { code: 'CLUB_MANAGE_ASSIGNED', description: 'Manage assigned club profile, apps, and events' },
  { code: 'CLUB_APPROVE', description: 'Create or approve clubs and assign coordinators' },
  { code: 'LOST_FOUND_CREATE', description: 'Submit lost or found reports' },
  { code: 'LOST_FOUND_MODERATE', description: 'Moderate lost and found listings' },
  { code: 'COMPLAINT_CREATE', description: 'Submit complaints' },
  { code: 'COMPLAINT_HANDLE_ASSIGNED', description: 'Comment and update assigned complaints' },
  { code: 'COMPLAINT_ROUTE_DEPT', description: 'Route and resolve department complaints' },
  { code: 'OPPORTUNITY_READ', description: 'Browse and bookmark opportunities' },
  { code: 'OPPORTUNITY_PUBLISH', description: 'Publish opportunities' },
  { code: 'OPPORTUNITY_APPROVE', description: 'Approve opportunities' },
  { code: 'ACHIEVEMENT_ISSUE', description: 'Issue verified student achievements' },
  { code: 'ANALYTICS_VIEW_DEPT', description: 'View department-scoped reports' },
  { code: 'ANALYTICS_VIEW_CAMPUS', description: 'View campus-wide analytics and audit logs' },
  { code: 'USER_ADMIN', description: 'Verify users, assign roles, and update account status' },
];

const ROLE_PERMISSION_MAP = {
  STUDENT: [
    'PROFILE_READ_SELF',
    'PROFILE_UPDATE_SELF',
    'ANNOUNCEMENT_READ',
    'EVENT_READ',
    'EVENT_REGISTER',
    'LOST_FOUND_CREATE',
    'COMPLAINT_CREATE',
    'OPPORTUNITY_READ',
  ],
  FACULTY: [
    'PROFILE_READ_SELF',
    'PROFILE_UPDATE_SELF',
    'ANNOUNCEMENT_READ',
    'ANNOUNCEMENT_CREATE',
    'EVENT_READ',
    'EVENT_CREATE',
    'EVENT_CHECKIN',
    'EVENT_CERTIFICATE_ISSUE',
    'LOST_FOUND_CREATE',
    'COMPLAINT_HANDLE_ASSIGNED',
    'OPPORTUNITY_READ',
    'OPPORTUNITY_PUBLISH',
    'ACHIEVEMENT_ISSUE',
  ],
  CLUB_COORDINATOR: [
    'PROFILE_READ_SELF',
    'PROFILE_UPDATE_SELF',
    'ANNOUNCEMENT_READ',
    'ANNOUNCEMENT_CREATE',
    'EVENT_READ',
    'EVENT_CREATE',
    'EVENT_CHECKIN',
    'EVENT_CERTIFICATE_ISSUE',
    'CLUB_MANAGE_ASSIGNED',
    'LOST_FOUND_CREATE',
    'COMPLAINT_CREATE',
    'OPPORTUNITY_READ',
    'ACHIEVEMENT_ISSUE',
  ],
  DEPARTMENT_ADMIN: [
    'PROFILE_READ_SELF',
    'PROFILE_UPDATE_SELF',
    'ANNOUNCEMENT_READ',
    'ANNOUNCEMENT_CREATE',
    'ANNOUNCEMENT_APPROVE',
    'ANNOUNCEMENT_PUBLISH',
    'EVENT_READ',
    'EVENT_CREATE',
    'EVENT_APPROVE',
    'EVENT_CHECKIN',
    'EVENT_CERTIFICATE_ISSUE',
    'LOST_FOUND_CREATE',
    'LOST_FOUND_MODERATE',
    'COMPLAINT_ROUTE_DEPT',
    'OPPORTUNITY_READ',
    'OPPORTUNITY_PUBLISH',
    'OPPORTUNITY_APPROVE',
    'ACHIEVEMENT_ISSUE',
    'ANALYTICS_VIEW_DEPT',
  ],
  SUPER_ADMIN: PERMISSIONS.map((p) => p.code),
};

const DEV_DEPARTMENTS = [
  { name: 'Computer Science and Engineering', code: 'CSE' },
  { name: 'Electronics and Communication Engineering', code: 'ECE' },
  { name: 'Mechanical Engineering', code: 'MECH' },
  { name: 'Civil Engineering', code: 'CIVIL' },
];

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to run development seed script in production.');
  }

  for (const role of ROLES) {
    await prisma.role.upsert({
      where: { name: role.name },
      update: { description: role.description },
      create: role,
    });
  }

  for (const perm of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { code: perm.code },
      update: { description: perm.description },
      create: perm,
    });
  }

  const allRoles = await prisma.role.findMany();
  const allPerms = await prisma.permission.findMany();
  const roleByName = Object.fromEntries(allRoles.map((r) => [r.name, r]));
  const permByCode = Object.fromEntries(allPerms.map((p) => [p.code, p]));

  for (const [roleName, permCodes] of Object.entries(ROLE_PERMISSION_MAP)) {
    const role = roleByName[roleName];
    for (const code of permCodes) {
      const perm = permByCode[code];
      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId: role.id,
            permissionId: perm.id,
          },
        },
        update: {},
        create: {
          roleId: role.id,
          permissionId: perm.id,
        },
      });
    }
  }

  for (const dept of DEV_DEPARTMENTS) {
    await prisma.department.upsert({
      where: { code: dept.code },
      update: { name: dept.name, isActive: true },
      create: dept,
    });
  }

  console.log(
    `Seeded ${ROLES.length} roles, ${PERMISSIONS.length} permissions, and ${DEV_DEPARTMENTS.length} dev departments.`
  );
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
