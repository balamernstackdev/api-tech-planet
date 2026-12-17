import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function run() {
  await prisma.banner.deleteMany({});
  console.log('Deleted old banners');

  const banners = [
    {
      title: 'Power Your Next Big Move',
      subtitle: 'Explore the latest laptops, gaming devices and technology for work, play and everything in between.',
      image: 'https://images.unsplash.com/photo-1600861194942-f883de0dfe96?q=80&w=2000&auto=format&fit=crop',
      link: '/products',
      position: 'HOME_HERO',
      sortOrder: 1,
      isActive: true
    },
    {
      title: 'Level Up Your Gaming Setup',
      subtitle: 'High-refresh displays, powerful GPUs, and RGB-ready builds.',
      image: 'https://images.unsplash.com/photo-1603302576837-37561b2e2302?auto=format&fit=crop&q=80&w=1920',
      link: '/category/gaming-laptops',
      position: 'HOME_HERO',
      sortOrder: 2,
      isActive: true
    },
    {
      title: 'Premium Laptops',
      subtitle: 'Thin. Fast. Uncompromising. Discover premium laptops designed for performance.',
      image: 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&q=80&w=1920',
      link: '/category/laptops',
      position: 'HOME_HERO',
      sortOrder: 3,
      isActive: true
    },
    {
      title: 'Business Technology',
      subtitle: 'Elegant business laptops and modern workspace accessories.',
      image: 'https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?auto=format&fit=crop&q=80&w=1920',
      link: '/category/business-laptops',
      position: 'HOME_HERO',
      sortOrder: 4,
      isActive: true
    },
    {
      title: 'Complete Your Perfect Setup',
      subtitle: 'Keyboards, mice, headphones and more — premium peripherals from top brands.',
      image: 'https://images.unsplash.com/photo-1595225476474-87563907a212?auto=format&fit=crop&q=80&w=1920',
      link: '/category/accessories',
      position: 'HOME_HERO',
      sortOrder: 5,
      isActive: true
    }
  ];

  for (const b of banners) {
    await prisma.banner.create({ data: b });
  }
  console.log('Seeded 5 new banners');
  await prisma.$disconnect();
}
run().catch(console.error);
