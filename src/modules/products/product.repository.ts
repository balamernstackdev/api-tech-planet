import { prisma } from '../../config/database';
import { Prisma } from '@prisma/client';

export class ProductRepository {
  
  async findAll(params: any) {
    const { 
      page = 1, limit = 20, search, category, categoryId, brand, brandId, 
      minPrice, maxPrice, sort, status, includeArchived 
    } = params;
    
    const parsedPage = Number(page) || 1;
    const parsedLimit = Number(limit) || 20;
    const skip = (parsedPage - 1) * parsedLimit;
    
    const where: Prisma.ProductWhereInput = {
      ...(status ? { status } : (includeArchived ? {} : { status: 'ACTIVE' })),
    };

    if (search) {
      where.OR = [
        { name: { contains: search } },
        { sku: { contains: search } },
        { productCode: { contains: search } },
        { brand: { name: { contains: search } } },
        { category: { name: { contains: search } } }
      ];
    }

    if (categoryId) where.categoryId = categoryId;
    if (category) {
      const categoryList = String(category)
        .split(',')
        .map((c) => c.trim().toLowerCase())
        .filter(Boolean);
      if (categoryList.length > 0) {
        where.category = {
          OR: [
            { slug: { in: categoryList } },
            { parent: { slug: { in: categoryList } } },
          ],
        };
      }
    }
    if (brandId) where.brandId = brandId;
    if (brand) {
      const brandList = String(brand)
        .split(',')
        .map((b) => b.trim().toLowerCase())
        .filter(Boolean);
      where.brand =
        brandList.length > 1
          ? { slug: { in: brandList } }
          : { slug: brandList[0] || brand };
    }

    if (minPrice || maxPrice) {
      where.sellingPrice = {};
      if (minPrice) where.sellingPrice.gte = Number(minPrice);
      if (maxPrice) where.sellingPrice.lte = Number(maxPrice);
    }

    // Sorting
    let orderBy: any = { createdAt: 'desc' };
    if (sort === 'price_asc') orderBy = { sellingPrice: 'asc' };
    else if (sort === 'price_desc') orderBy = { sellingPrice: 'desc' };
    else if (sort === 'name_asc') orderBy = { name: 'asc' };
    else if (sort === 'name_desc') orderBy = { name: 'desc' };
    else if (sort === 'oldest') orderBy = { createdAt: 'asc' };

    const [total, products] = await prisma.$transaction([
      prisma.product.count({ where }),
      prisma.product.findMany({
        where,
        skip,
        take: parsedLimit,
        orderBy,
        include: {
          brand: true,
          category: true,
          images: { where: { isPrimary: true }, take: 1 },
          variants: {
            include: { inventory: true }
          }
        }
      })
    ]);

    return { total, products, page: parsedPage, limit: parsedLimit, totalPages: Math.ceil(total / parsedLimit) };
  }

  async findBySlug(slug: string, _includeAdminData: boolean = false) {
    return prisma.product.findUnique({
      where: { slug },
      include: {
        brand: true,
        category: true,
        images: { orderBy: { sortOrder: 'asc' } },
        specifications: { include: { specification: { include: { group: true } } } },
        variants: {
          include: { 
            inventory: true,
            optionValues: { include: { optionValue: { include: { option: true } } } }
          }
        },
        options: { include: { values: true } }
      }
    });
  }

  async findById(id: string) {
    return prisma.product.findUnique({ where: { id } });
  }

  async findByIds(ids: string[]) {
    return prisma.product.findMany({
      where: { id: { in: ids }, status: 'ACTIVE' },
      include: {
        brand: true,
        category: true,
        images: { where: { isPrimary: true }, take: 1 },
        variants: {
          include: { inventory: true }
        }
      }
    });
  }

  async checkSkuExists(sku: string) {
    const p = await prisma.product.findUnique({ where: { sku } });
    const v = await prisma.productVariant.findUnique({ where: { sku } });
    return !!(p || v);
  }

  async create(data: any) {
    // Generate Product Code safely via a simple custom generator since we don't have triggers
    const code = `PROD-${Date.now().toString().slice(-6)}${Math.floor(Math.random()*1000)}`;
    
    return prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          productCode: code,
          name: data.name,
          slug: data.slug,
          sku: data.sku,
          brandId: data.brandId,
          categoryId: data.categoryId,
          productType: data.productType,
          mrp: data.mrp,
          sellingPrice: data.sellingPrice,
          status: data.status || 'DRAFT',
          images: data.images ? {
            create: data.images.map((img: any, idx: number) => ({
              url: img.url,
              isPrimary: img.isPrimary || idx === 0,
              sortOrder: idx
            }))
          } : undefined
        }
      });

      if (data.variants && data.variants.length > 0) {
        for (const v of data.variants) {
          await tx.productVariant.create({
            data: {
              productId: product.id,
              variantCode: `VAR-${Date.now().toString().slice(-6)}${Math.floor(Math.random()*1000)}`,
              sku: v.sku,
              price: v.price,
              mrp: v.mrp,
              inventory: {
                create: { quantity: v.stock }
              }
            }
          });
        }
      } else {
        // Create default variant for SIMPLE product
        await tx.productVariant.create({
          data: {
            productId: product.id,
            variantCode: `VAR-${code}`,
            sku: `${data.sku}-BASE`,
            price: data.sellingPrice,
            mrp: data.mrp,
            inventory: { create: { quantity: 0 } }
          }
        });
      }

      return product;
    });
  }

  async update(id: string, data: any) {
    return prisma.product.update({ where: { id }, data });
  }

  async bulkUpdateStatus(productIds: string[], status: string) {
    return prisma.product.updateMany({
      where: { id: { in: productIds } },
      data: { status }
    });
  }

  async bulkUpdateCategory(productIds: string[], categoryId: string) {
    return prisma.product.updateMany({
      where: { id: { in: productIds } },
      data: { categoryId }
    });
  }

  async getKPIs() {
    const [total, active, draft, inactive] = await Promise.all([
      prisma.product.count(),
      prisma.product.count({ where: { status: 'ACTIVE' } }),
      prisma.product.count({ where: { status: 'DRAFT' } }),
      prisma.product.count({ where: { status: 'INACTIVE' } })
    ]);

    // Calculate stock KPIs by looking at variants
    // A product is low stock if total available stock is > 0 and <= threshold
    // A product is out of stock if total available stock == 0
    const variants = await prisma.productVariant.findMany({
      include: { inventory: true }
    });

    const productStockMap = new Map<string, { qty: number; threshold: number }>();
    for (const v of variants) {
      if (v.inventory) {
        const qty = Math.max(0, v.inventory.quantity - v.inventory.reservedQuantity);
        const threshold = v.inventory.lowStockThreshold || 5;
        const current = productStockMap.get(v.productId) || { qty: 0, threshold: 5 };
        productStockMap.set(v.productId, { 
          qty: current.qty + qty, 
          threshold: Math.max(current.threshold, threshold) 
        });
      }
    }

    let lowStock = 0;
    let outOfStock = 0;
    for (const [, data] of productStockMap.entries()) {
      if (data.qty === 0) outOfStock++;
      else if (data.qty <= data.threshold) lowStock++;
    }

    return { total, active, draft, inactive, lowStock, outOfStock };
  }
}
