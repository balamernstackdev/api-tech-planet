import { z } from 'zod';

export const getProductsSchema = z.object({
  query: z.object({
    page: z.string().regex(/^\d+$/).optional().transform(Number),
    limit: z.string().regex(/^\d+$/).optional().transform(Number),
    search: z.string().optional(),
    category: z.string().optional(),
    categoryId: z.string().optional(),
    brand: z.string().optional(),
    brandId: z.string().optional(),
    minPrice: z.string().regex(/^\d+$/).optional().transform(Number),
    maxPrice: z.string().regex(/^\d+$/).optional().transform(Number),
    sort: z.enum(['newest', 'oldest', 'price_asc', 'price_desc', 'name_asc', 'name_desc', 'rating', 'popular']).optional(),
    rating: z.string().regex(/^[1-5]$/).optional().transform(Number),
    availability: z.enum(['in_stock', 'low_stock', 'out_of_stock']).optional(),
    includeArchived: z.enum(['true', 'false']).optional().transform(v => v === 'true')
  }).passthrough() // Allow dynamic attribute filters like ram=16GB
});

export const getBatchProductsSchema = z.object({
  query: z.object({
    ids: z.string().min(1, 'ids query parameter is required (comma separated)')
  })
});

export const bulkStatusSchema = z.object({
  body: z.object({
    productIds: z.array(z.string()).min(1),
    status: z.enum(['DRAFT', 'ACTIVE', 'ARCHIVED'])
  })
});

// Create product schema (simplified for foundation)
export const createProductSchema = z.object({
  body: z.object({
    name: z.string().min(2),
    slug: z.string().min(2),
    sku: z.string().min(2),
    brandId: z.string(),
    categoryId: z.string(),
    productType: z.enum(['SIMPLE', 'VARIABLE']),
    mrp: z.number().positive(),
    sellingPrice: z.number().positive(),
    status: z.enum(['DRAFT', 'ACTIVE', 'ARCHIVED']).optional(),
    images: z.array(z.object({
      url: z.string().url(),
      isPrimary: z.boolean().optional()
    })).optional(),
    variants: z.array(z.object({
      sku: z.string(),
      price: z.number().positive(),
      mrp: z.number().positive(),
      stock: z.number().int().min(0)
    })).optional()
  })
});

export const updateProductSchema = z.object({
  body: z.object({
    name: z.string().min(2).optional(),
    slug: z.string().min(2).optional(),
    brandId: z.string().optional(),
    categoryId: z.string().optional(),
    mrp: z.number().positive().optional(),
    sellingPrice: z.number().positive().optional(),
    status: z.enum(['DRAFT', 'ACTIVE', 'ARCHIVED']).optional(),
  })
});
