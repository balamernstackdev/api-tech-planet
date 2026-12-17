import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const asus = await prisma.product.findUnique({ where: { sku: 'LAP-ASUS-ROG-G16' } });
  if (asus) {
    await prisma.productImage.create({
      data: {
        productId: asus.id,
        url: '/images/products/asus_rog_strix.jpg',
        isPrimary: true,
      }
    });
  }

  const dell = await prisma.product.findUnique({ where: { sku: 'LAP-DELL-XPS15' } });
  if (dell) {
    await prisma.productImage.create({
      data: {
        productId: dell.id,
        url: '/images/products/dell_xps_15.jpg',
        isPrimary: true,
      }
    });
  }

  const macbook = await prisma.product.findUnique({ where: { sku: 'LAP-APP-MBPM3' } });
  if (macbook) {
    await prisma.productImage.create({
      data: {
        productId: macbook.id,
        url: '/images/products/macbook_pro_m3.jpg',
        isPrimary: true,
      }
    });
  }

  console.log('Product images created successfully in DB');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
