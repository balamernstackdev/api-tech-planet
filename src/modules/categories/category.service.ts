import { CategoryRepository } from './category.repository';
import { AppError } from '../../utils/AppError';
import { prisma } from '../../config/database';
import {
  getMegaMenuCache,
  setMegaMenuCache,
  invalidateMegaMenuCache,
} from './megaMenuCache';

// Preferred brand ordering per top-level category when product-level associations are sparse
const CATEGORY_BRAND_AFFINITY: Record<string, string[]> = {
  laptops: ['dell', 'hp', 'lenovo', 'asus', 'acer', 'apple', 'msi'],
  monitors: ['lg', 'samsung', 'dell', 'asus', 'acer', 'msi', 'hp'],
  keyboards: ['logitech', 'asus', 'msi', 'dell', 'hp', 'lenovo'],
  mice: ['logitech', 'asus', 'msi', 'hp', 'dell', 'lenovo'],
  headsets: ['logitech', 'asus', 'msi', 'apple', 'samsung', 'hp'],
  storage: ['samsung', 'kingston', 'wd', 'asus', 'lenovo'],
  networking: ['asus', 'dell', 'hp', 'lenovo', 'samsung'],
  'laptop-bags': ['dell', 'hp', 'lenovo', 'asus', 'acer'],
  accessories: ['logitech', 'apple', 'samsung', 'anker', 'dell', 'hp'],
};

export class CategoryService {
  private repository = new CategoryRepository();

  async getPublicCategories() {
    const categories = await this.repository.findAll();
    
    const mapCategory = (c: any): any => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      imageUrl: c.image,
      productCount: c._count?.products || 0,
      parentId: c.parentId,
      isFeatured: c.isFeatured,
      sortOrder: c.sortOrder,
      children: c.children ? c.children.map(mapCategory) : []
    });

    return categories.map(mapCategory);
  }

  async getMegaMenuData() {
    const cached = getMegaMenuCache<any>();
    if (cached) return cached;

    const now = new Date();

    // 3 parallel queries — zero N+1
    const [rawCategories, rawBrands, rawBanners] = await Promise.all([
      prisma.category.findMany({
        where: { isActive: true, parentId: null },
        include: {
          _count: { select: { products: true } },
          children: {
            where: { isActive: true },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
            include: {
              _count: { select: { products: true } },
            },
          },
        },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      prisma.brand.findMany({
        where: { isActive: true },
        orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
        include: {
          products: {
            where: { status: 'ACTIVE' },
            select: {
              categoryId: true,
              category: { select: { parentId: true } },
            },
          },
        },
      }),
      prisma.banner.findMany({
        where: {
          isActive: true,
          position: { in: ['MEGA_MENU', 'HOME_HERO'] },
          AND: [
            { OR: [{ startDate: null }, { startDate: { lte: now } }] },
            { OR: [{ endDate: null }, { endDate: { gte: now } }] },
          ],
        },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
      }),
    ]);

    const brandBySlug = new Map(rawBrands.map((b) => [b.slug.toLowerCase(), b]));

    const megaMenuBanners = rawBanners.filter((b) => b.position === 'MEGA_MENU');
    const heroBanners = rawBanners.filter((b) => b.position === 'HOME_HERO');
    const primaryHero = heroBanners[0] || null;

    const categories = rawCategories.map((cat) => {
      const childIds = new Set(cat.children.map((ch) => ch.id));

      // 1. Brands with active products directly in this category or its subcategories
      const productLinkedBrands = rawBrands.filter((b) =>
        b.products.some(
          (p) =>
            p.categoryId === cat.id ||
            childIds.has(p.categoryId) ||
            p.category?.parentId === cat.id
        )
      );

      // 2. Supplement with affinity-ordered active DB brands so every category has up to 6 real brands
      const seenIds = new Set(productLinkedBrands.map((b) => b.id));
      const mergedBrands = [...productLinkedBrands];
      const affinitySlugs = CATEGORY_BRAND_AFFINITY[cat.slug] || [];
      for (const slug of affinitySlugs) {
        const match = brandBySlug.get(slug);
        if (match && !seenIds.has(match.id)) {
          mergedBrands.push(match);
          seenIds.add(match.id);
        }
      }
      if (mergedBrands.length < 5) {
        for (const b of rawBrands) {
          if (!seenIds.has(b.id)) {
            mergedBrands.push(b);
            seenIds.add(b.id);
          }
          if (mergedBrands.length >= 5) break;
        }
      }

      // 3. Find matching promotional banner from DB (prefer MEGA_MENU matching category slug, else HERO)
      const matchingBanner =
        megaMenuBanners.find(
          (b) =>
            b.link?.toLowerCase().includes(cat.slug.toLowerCase()) ||
            b.title?.toLowerCase().includes(cat.name.toLowerCase())
        ) ||
        heroBanners.find(
          (b) =>
            b.link?.toLowerCase().includes(cat.slug.toLowerCase()) ||
            b.title?.toLowerCase().includes(cat.name.toLowerCase())
        ) ||
        primaryHero;

      const promo = {
        title: `Latest ${cat.name}`,
        subtitle:
          cat.description ||
          `Powerful performance and top-rated ${cat.name.toLowerCase()} for work, play and more.`,
        badgeLabel: matchingBanner?.badgeLabel || 'Up to',
        badgeValue: matchingBanner?.badgeValue || '40%',
        badgeSubtext: matchingBanner?.badgeSubtext || 'OFF',
        image: cat.image || matchingBanner?.image || `/images/categories/${cat.slug}.jpg`,
        ctaText: `Shop ${cat.name}`,
        ctaUrl: `/category/${cat.slug}`,
      };

      return {
        id: cat.id,
        name: cat.name,
        slug: cat.slug,
        description:
          cat.description ||
          `Explore the latest ${cat.name.toLowerCase()} for work, gaming and everyday use.`,
        imageUrl: cat.image,
        sortOrder: cat.sortOrder,
        productCount: cat._count?.products || 0,
        children: cat.children.map((ch) => ({
          id: ch.id,
          name: ch.name,
          slug: ch.slug,
          imageUrl: ch.image,
          sortOrder: ch.sortOrder,
          productCount: ch._count?.products || 0,
        })),
        brands: mergedBrands.slice(0, 6).map((b) => ({
          id: b.id,
          name: b.name,
          slug: b.slug,
          logo: b.logo,
        })),
        promo,
      };
    });

    const result = { categories };
    setMegaMenuCache(result);
    return result;
  }

  async getAdminCategories() {
    return this.repository.findAdminAll();
  }

  async getCategoryBySlug(slug: string) {
    const category = await this.repository.findBySlug(slug);
    if (!category || !category.isActive) {
      throw new AppError('Category not found', 404);
    }
    return category;
  }

  async createCategory(data: any) {
    const existing = await this.repository.findBySlug(data.slug);
    if (existing) {
      throw new AppError('Category slug already exists', 409);
    }
    
    if (data.parentId) {
      const parent = await this.repository.findById(data.parentId);
      if (!parent) throw new AppError('Parent category not found', 404);
    }

    const created = await this.repository.create({
      name: data.name,
      slug: data.slug,
      description: data.description,
      image: data.image,
      isActive: data.isActive ?? true,
      isFeatured: data.isFeatured ?? false,
      sortOrder: data.sortOrder ?? 0,
      seoTitle: data.seoTitle,
      seoDescription: data.seoDescription,
      parent: data.parentId ? { connect: { id: data.parentId } } : undefined
    });
    invalidateMegaMenuCache();
    return created;
  }

  async updateCategory(id: string, data: any) {
    const category = await this.repository.findById(id);
    if (!category) throw new AppError('Category not found', 404);

    if (data.slug && data.slug !== category.slug) {
      const existing = await this.repository.findBySlug(data.slug);
      if (existing) throw new AppError('Category slug already exists', 409);
    }

    const updateData: any = { ...data };
    delete updateData.parentId;

    if (data.parentId !== undefined) {
      if (data.parentId === id) throw new AppError('Category cannot be its own parent', 400);
      if (data.parentId !== null) {
        const parent = await this.repository.findById(data.parentId);
        if (!parent) throw new AppError('Parent category not found', 404);
        
        // Prevent circular (1-level deep check)
        if (parent.parentId === id) throw new AppError('Circular reference detected', 400);
        
        updateData.parent = { connect: { id: data.parentId } };
      } else {
        updateData.parent = { disconnect: true };
      }
    }

    const updated = await this.repository.update(id, updateData);
    invalidateMegaMenuCache();
    return updated;
  }

  async deleteCategory(id: string) {
    const category = await this.repository.findById(id);
    if (!category) throw new AppError('Category not found', 404);

    if (category.children.length > 0) {
      throw new AppError('Cannot delete category with child categories', 409);
    }

    if (category.products.length > 0) {
      throw new AppError('Cannot delete category with associated products', 409);
    }

    const deleted = await this.repository.delete(id);
    invalidateMegaMenuCache();
    return deleted;
  }
}
