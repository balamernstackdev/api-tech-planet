import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  const email = 'superadmin@techplanet.com';
  const password = 'tech@123';

  const user = await prisma.user.findUnique({
    where: { email },
    include: { role: true }
  });

  if (!user) {
    console.log('❌ User NOT found in database!');
    return;
  }

  console.log('✅ User found:', user.email);
  console.log('   Role:', user.role.name);
  console.log('   isActive:', user.isActive);
  console.log('   Stored hash (first 30 chars):', user.passwordHash.substring(0, 30));

  const isValid = await bcrypt.compare(password, user.passwordHash);
  console.log('   Password match:', isValid ? '✅ YES' : '❌ NO');

  if (!isValid) {
    // Rehash and update
    console.log('\n🔧 Rehashing and updating password...');
    const newHash = await bcrypt.hash(password, 12);
    await prisma.user.update({
      where: { email },
      data: { passwordHash: newHash }
    });
    const verify = await bcrypt.compare(password, newHash);
    console.log('   New hash verify:', verify ? '✅ OK' : '❌ FAIL');
  }
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
