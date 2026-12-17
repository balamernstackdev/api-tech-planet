import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('Starting seed...');

  // 1. Seed Roles
  const roles = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'STAFF', 'CUSTOMER'];
  const roleRecords: Record<string, string> = {};

  for (const roleName of roles) {
    const role = await prisma.role.upsert({
      where: { name: roleName },
      update: {},
      create: { name: roleName, description: `${roleName} Role` },
    });
    roleRecords[roleName] = role.id;
  }
  console.log('Roles seeded.');

  // 2. Seed Permissions
  const permissions = [
    'products.read', 'products.create', 'products.update', 'products.delete',
    'orders.read', 'orders.update',
    'inventory.read', 'inventory.update',
    'customers.read', 'customers.update',
    'coupons.read', 'coupons.create', 'coupons.update', 'coupons.delete',
    'reviews.read', 'reviews.update', 'reviews.delete',
    'banners.read', 'banners.create', 'banners.update', 'banners.delete',
    'settings.read', 'settings.update'
  ];

  for (const permName of permissions) {
    const permission = await prisma.permission.upsert({
      where: { name: permName },
      update: {},
      create: { name: permName, description: `Permission to ${permName}` },
    });

    // Assign to SUPER_ADMIN
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: roleRecords['SUPER_ADMIN'], permissionId: permission.id } },
      update: {},
      create: { roleId: roleRecords['SUPER_ADMIN'], permissionId: permission.id },
    });
  }
  console.log('Permissions seeded.');

  // 3. Seed Admin User
  const adminEmail = process.env.ADMIN_EMAIL || 'admin@example.com';
  const adminPassword = process.env.ADMIN_PASSWORD || 'Admin123!';
  const hashedPassword = await bcrypt.hash(adminPassword, 12);

  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      firstName: 'System',
      lastName: 'Admin',
      email: adminEmail,
      phone: '1234567890',
      passwordHash: hashedPassword,
      roleId: roleRecords['SUPER_ADMIN'],
      isActive: true,
      isEmailVerified: true
    },
  });
  console.log('Admin user seeded.');

  // 4. Seed Categories
  const categories = [
    { name: 'Laptops', slug: 'laptops' },
    { name: 'Gaming Laptops', slug: 'gaming-laptops', parentSlug: 'laptops' },
    { name: 'Business Laptops', slug: 'business-laptops', parentSlug: 'laptops' },
    { name: 'Monitors', slug: 'monitors' },
    { name: 'Keyboards', slug: 'keyboards' },
    { name: 'Mice', slug: 'mice' },
    { name: 'Headsets', slug: 'headsets' },
    { name: 'Storage', slug: 'storage' },
    { name: 'Networking', slug: 'networking' },
    { name: 'Laptop Bags', slug: 'laptop-bags' },
    { name: 'Accessories', slug: 'accessories' }
  ];

  const catMap: Record<string, string> = {};

  for (const cat of categories) {
    let parentId = null;
    if (cat.parentSlug && catMap[cat.parentSlug]) {
      parentId = catMap[cat.parentSlug];
    }

    const catImage = `/images/categories/${cat.slug}.jpg`;
    const created = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: { parentId, image: catImage },
      create: {
        name: cat.name,
        slug: cat.slug,
        image: catImage,
        parentId
      }
    });
    catMap[cat.slug] = created.id;
  }
  console.log('Categories seeded.');

  // 5. Seed Brands
  const brands = ['Dell', 'HP', 'Lenovo', 'ASUS', 'Acer', 'MSI', 'Apple', 'Logitech', 'Samsung', 'LG', 'Kingston', 'WD'];
  const brandMap: Record<string, string> = {};

  for (const bName of brands) {
    const bSlug = bName.toLowerCase();
    const bLogo = `/images/brands/${bSlug}.svg`;
    const brand = await prisma.brand.upsert({
      where: { slug: bSlug },
      update: { logo: bLogo },
      create: { name: bName, slug: bSlug, logo: bLogo }
    });
    brandMap[bName] = brand.id;
  }
  console.log('Brands seeded.');

  // 6. Seed Sample Product
  const sampleProductSku = 'LAP-ASUS-ROG-G16';
  
  const existingProduct = await prisma.product.findUnique({ where: { sku: sampleProductSku }});
  
  if (!existingProduct) {
    const product = await prisma.product.create({
      data: {
        name: 'ASUS ROG Strix G16 (2024)',
        slug: 'asus-rog-strix-g16',
        sku: sampleProductSku,
        productType: 'VARIABLE',
        status: 'ACTIVE',
        brandId: brandMap['ASUS'],
        categoryId: catMap['gaming-laptops'],
        mrp: 149990,
        sellingPrice: 129990,
        costPrice: 100000,
        variants: {
          create: [
            {
              sku: 'LAP-ASUS-ROG-G16-16-512',
              price: 129990,
              mrp: 149990,
              inventory: {
                create: { quantity: 10, lowStockThreshold: 2 }
              }
            }
          ]
        }
      }
    });
    console.log(`Sample product created: ${product.name}`);
  }

  // 7. Seed Banners
  const banners = [
    {
      title: 'Back to School Laptop Deals',
      subtitle: 'Up to 20% off on premium laptops',
      image: 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?q=80&w=2000&auto=format&fit=crop',
      position: 'HOME_HERO',
      link: '/category/Laptops',
      isActive: true,
      sortOrder: 1
    },
    {
      title: 'Next Gen Gaming',
      subtitle: 'Experience RTX 4000 series',
      image: 'https://images.unsplash.com/photo-1600861194942-f883de0dfe96?q=80&w=2000&auto=format&fit=crop',
      position: 'HOME_HERO',
      link: '/category/gaming-laptops',
      isActive: true,
      sortOrder: 2
    }
  ];

  for (const b of banners) {
    const existing = await prisma.banner.findFirst({ where: { title: b.title }});
    if (!existing) {
      await prisma.banner.create({ data: b });
      console.log(`Banner created: ${b.title}`);
    }
  }

  // 8. Add generic laptops to 'laptops' category so they show up
  const extraLaptops = [
    {
      name: 'Dell XPS 15 (2024)',
      slug: 'dell-xps-15',
      sku: 'LAP-DELL-XPS15',
      brand: 'Dell',
      price: 150000,
      mrp: 180000,
      categorySlug: 'laptops'
    },
    {
      name: 'MacBook Pro M3 14"',
      slug: 'macbook-pro-m3',
      sku: 'LAP-APP-MBPM3',
      brand: 'Apple',
      price: 169990,
      mrp: 179990,
      categorySlug: 'laptops'
    }
  ];

  for (const l of extraLaptops) {
    const existing = await prisma.product.findUnique({ where: { sku: l.sku } });
    if (!existing) {
      const p = await prisma.product.create({
        data: {
          productCode: `PROD-${Math.floor(Math.random()*1000000)}`,
          name: l.name,
          slug: l.slug,
          sku: l.sku,
          productType: 'SIMPLE',
          status: 'ACTIVE',
          brandId: brandMap[l.brand],
          categoryId: catMap[l.categorySlug],
          mrp: l.mrp,
          sellingPrice: l.price,
          costPrice: l.price * 0.8,
          variants: {
            create: [
              {
                sku: `${l.sku}-BASE`,
                price: l.price,
                mrp: l.mrp,
                inventory: { create: { quantity: 15, lowStockThreshold: 5 } }
              }
            ]
          }
        }
      });
      console.log(`Extra product created: ${p.name}`);
    }
  }

  console.log('Seed completed successfully.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
