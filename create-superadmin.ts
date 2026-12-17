import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  const email = 'superadmin@techplanet.com';
  const password = 'tech@123';
  const hashedPassword = await bcrypt.hash(password, 12);

  // 1. Ensure the SUPER_ADMIN role exists
  const superAdminRole = await prisma.role.upsert({
    where: { name: 'SUPER_ADMIN' },
    update: {},
    create: {
      name: 'SUPER_ADMIN',
      description: 'Super Administrator with full access'
    }
  });

  console.log('Role ensured:', superAdminRole.name, '| id:', superAdminRole.id);

  // 2. Check if user already exists
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log('Super admin user already exists:', existing.email);
    return;
  }

  // 3. Create the super admin user
  const superAdmin = await prisma.user.create({
    data: {
      email,
      passwordHash: hashedPassword,
      firstName: 'Super',
      lastName: 'Admin',
      phone: '9999999999',
      roleId: superAdminRole.id,
      isEmailVerified: true,
    }
  });

  console.log('✅ Super admin created successfully!');
  console.log('   Email   :', superAdmin.email);
  console.log('   Password: tech@123');
  console.log('   Role    :', superAdminRole.name);
}

main()
  .catch((e) => {
    console.error('Error:', e.message);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
