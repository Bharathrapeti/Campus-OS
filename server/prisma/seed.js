import { PrismaClient } from '@prisma/client';
import { PERMISSIONS, ROLES, syncRbacCatalog } from './rbacData.js';

const prisma = new PrismaClient();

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

  await syncRbacCatalog(prisma);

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
