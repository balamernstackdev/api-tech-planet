import { z } from 'zod';

export const addCartItemSchema = z.object({
  body: z.object({
    productId: z.string().min(1, 'Product ID is required'),
    variantId: z.string().optional().nullable(),
    quantity: z.number().int().min(1, 'Quantity must be at least 1').max(99, 'Maximum 99 units per item'),
  })
});

export const updateCartItemSchema = z.object({
  params: z.object({ id: z.string() }),
  body: z.object({
    quantity: z.number().int().min(1, 'Quantity must be at least 1').max(99, 'Maximum 99 units per item'),
  })
});

export const addWishlistItemSchema = z.object({
  body: z.object({
    productId: z.string().min(1, 'Product ID is required'),
  })
});

export const mergeWishlistSchema = z.object({
  body: z.object({
    productIds: z.array(z.string()).min(1, 'Product IDs array is required'),
  })
});
