import { PrismaClient } from '@prisma/client';
import { PERMISSIONS, ROLES, syncRbacCatalog } from './rbacData.js';

const prisma = new PrismaClient();

async function main() {
  await syncRbacCatalog(prisma);
  console.log(`Synchronized ${ROLES.length} roles and ${PERMISSIONS.length} permissions.`);
}

main()
  .catch((err) => {
    console.error('RBAC bootstrap failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
