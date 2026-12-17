import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function seed() {
  const accounts = [
    { code: '1100', name: 'Cash and Bank', type: 'ASSET' },
    { code: '1200', name: 'Accounts Receivable', type: 'ASSET' },
    { code: '1300', name: 'Inventory', type: 'ASSET' },
    { code: '1400', name: 'Input GST Receivable', type: 'ASSET' },
    
    { code: '2100', name: 'Accounts Payable', type: 'LIABILITY' },
    { code: '2200', name: 'GST Payable', type: 'LIABILITY' },

    { code: '3000', name: 'Owner Equity', type: 'EQUITY' },

    { code: '4100', name: 'Product Sales', type: 'REVENUE' },
    { code: '4200', name: 'Shipping Revenue', type: 'REVENUE' },

    { code: '5100', name: 'Cost of Goods Sold', type: 'EXPENSE' },
    { code: '5200', name: 'Discounts Given', type: 'EXPENSE' },
    { code: '5300', name: 'Payment Gateway Fees', type: 'EXPENSE' }
  ];

  for (const acc of accounts) {
    await prisma.account.upsert({
      where: { code: acc.code },
      update: {},
      create: acc
    });
  }
  
  await prisma.financialPeriod.upsert({
    where: { name: 'April 2026' },
    update: {},
    create: {
      name: 'April 2026',
      startDate: new Date('2026-04-01T00:00:00Z'),
      endDate: new Date('2026-04-30T23:59:59Z'),
      status: 'OPEN'
    }
  });
  
  await prisma.financialPeriod.upsert({
    where: { name: 'September 2026' },
    update: {},
    create: {
      name: 'September 2026',
      startDate: new Date('2026-09-01T00:00:00Z'),
      endDate: new Date('2026-09-30T23:59:59Z'),
      status: 'OPEN'
    }
  });

  console.log('Accounting seed complete.');
}

seed().catch(console.error).finally(() => prisma.$disconnect());
