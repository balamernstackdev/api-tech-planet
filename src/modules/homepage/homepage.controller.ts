import { Request, Response } from 'express';
import { prisma } from '../../config/database';
import { bannerService } from '../banners/banner.service';

interface HomepageCacheEntry {
  data: Record<string, unknown>;
  expiresAt: number;
}

const CACHE_TTL_MS = 60 * 1000; // 60 seconds
let homepageCache: HomepageCacheEntry | null = null;
let inflightPromise: Promise<Record<string, unknown>> | null = null;

function formatBestSeller(p: any, isBestSellerFlag: boolean) {
  const sellingPrice = Number(p.sellingPrice || 0);
  const mrp = Number(p.mrp || 0);
  const discountPercentage =
    mrp > sellingPrice && sellingPrice > 0
      ? Math.round(((mrp - sellingPrice) / mrp) * 100)
      : 0;
  const primaryVariant =
    Array.isArray(p.variants) && p.variants.length > 0 ? p.variants[0] : null;
  const totalStock =
    Array.isArray(p.variants) && p.variants.length > 0
      ? p.variants.reduce(
          (sum: number, v: any) => sum + Number(v.inventory?.quantity ?? 0),
          0
        )
      : 0;

  return {
    ...p,
    price: sellingPrice,
    sellingPrice,
    mrp,
    discountPercentage,
    rating: Number(p.averageRating ?? p.rating ?? 0),
    reviewCount: Number(p.reviewCount ?? 0),
    stockQuantity: totalStock,
    inStock: totalStock > 0,
    defaultVariantId: primaryVariant?.id ?? null,
    isBestSeller: isBestSellerFlag,
  };
}

async function loadHomepagePayload(): Promise<Record<string, unknown>> {
  const productInclude = {
    images: { orderBy: [{ isPrimary: 'desc' as const }, { sortOrder: 'asc' as const }], take: 2 },
    brand: true,
    category: true,
    variants: {
      include: {
        inventory: true,
      },
    },
  };

  // Run all independent database queries in parallel instead of sequentially
  const [
    heroBanners,
    rawCategories,
    bestSellingItems,
    activeProductsPool,
    allActiveBrands,
  ] = await Promise.all([
    bannerService.getActiveBanners('HOME_HERO').catch((e) => {
      console.error('heroBanners error', e);
      return [];
    }),
    prisma.category
      .findMany({
        where: { isActive: true },
        take: 8,
        orderBy: { sortOrder: 'asc' },
        include: {
          _count: {
            select: { products: true },
          },
        },
      })
      .catch((e) => {
        console.error('popularCategories error', e);
        return [];
      }),
    prisma.orderItem
      .groupBy({
        by: ['productId'],
        _sum: { quantity: true },
        where: {
          order: {
            paymentStatus: { in: ['PAID', 'AUTHORIZED'] },
            orderStatus: { notIn: ['CANCELLED', 'FAILED', 'EXPIRED'] },
          },
          product: { status: 'ACTIVE' },
        },
        orderBy: { _sum: { quantity: 'desc' } },
        take: 8,
      })
      .catch((e) => {
        console.error('bestSellingItems error', e);
        return [];
      }),
    prisma.product
      .findMany({
        where: { status: 'ACTIVE' },
        take: 32,
        include: productInclude,
        orderBy: [{ reviewCount: 'desc' }, { createdAt: 'desc' }],
      })
      .catch((e) => {
        console.error('activeProductsPool error', e);
        return [];
      }),
    prisma.brand
      .findMany({
        where: { isActive: true },
        take: 8,
        orderBy: [{ isFeatured: 'desc' }, { displayOrder: 'asc' }, { name: 'asc' }],
      })
      .catch((e) => {
        console.error('brands error', e);
        return [];
      }),
  ]);

  const popularCategories = rawCategories.map((c: any) => ({
    ...c,
    productCount: c._count?.products ?? 0,
    imageUrl: c.image,
  }));

  // Build Best Sellers (order-based first, then top reviewed/recent from pool)
  const poolById = new Map<string, any>(activeProductsPool.map((p: any) => [p.id, p]));
  const orderedIds = bestSellingItems.map((item: any) => item.productId);
  const bestSellerSet = new Set<string>();
  const bestSellers: any[] = [];

  for (const id of orderedIds) {
    const prod = poolById.get(id);
    if (prod && !bestSellerSet.has(prod.id)) {
      bestSellerSet.add(prod.id);
      bestSellers.push(formatBestSeller(prod, true));
    }
  }

  for (const prod of activeProductsPool) {
    if (bestSellers.length >= 8) break;
    if (!bestSellerSet.has(prod.id)) {
      bestSellerSet.add(prod.id);
      bestSellers.push(formatBestSeller(prod, Boolean((prod as any).isFeatured)));
    }
  }

  // Derive remaining sections directly from the single fetched activeProductsPool (zero extra DB roundtrips!)
  const deals = activeProductsPool
    .filter((p: any) => Number(p.mrp || 0) > Number(p.sellingPrice || 0))
    .slice(0, 4);

  const featuredProducts = [...activeProductsPool]
    .sort((a: any, b: any) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 8);

  const newArrivals = [...activeProductsPool]
    .sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 8);

  const gamingProducts = activeProductsPool
    .filter((p: any) => p.category?.slug?.toLowerCase().includes('gaming'))
    .slice(0, 4);

  const accessorySlugs = new Set([
    'accessories',
    'mice',
    'gaming-mice',
    'keyboards',
    'mechanical-keyboards',
    'headsets',
    'gaming-headsets',
  ]);
  const accessories = activeProductsPool
    .filter((p: any) => accessorySlugs.has(p.category?.slug?.toLowerCase() || ''))
    .slice(0, 4);

  return {
    heroBanners,
    popularCategories,
    bestSellers,
    deals,
    featuredProducts,
    brands: allActiveBrands,
    newArrivals,
    gamingProducts,
    accessories,
  };
}

export const getHomepageData = async (_req: Request, res: Response) => {
  try {
    const now = Date.now();

    if (homepageCache && homepageCache.expiresAt > now) {
      res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
      res.json({ success: true, data: homepageCache.data });
      return;
    }

    if (!inflightPromise) {
      inflightPromise = loadHomepagePayload()
        .then((data) => {
          homepageCache = { data, expiresAt: Date.now() + CACHE_TTL_MS };
          return data;
        })
        .finally(() => {
          inflightPromise = null;
        });
    }

    const data = await inflightPromise;
    res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
    res.json({ success: true, data });
  } catch (error) {
    console.error('Homepage API Error:', error);
    res.status(500).json({ success: false, message: 'Failed to load homepage data' });
  }
};
