import { z } from 'zod';

export const createReviewSchema = z.object({
  body: z.object({
    productId: z.string().min(1, 'Product ID is required'),
    rating: z.number().int().min(1).max(5),
    title: z.string().min(5).max(100),
    comment: z.string().min(20).max(2000),
  }),
});

export const updateReviewSchema = z.object({
  body: z.object({
    rating: z.number().int().min(1).max(5).optional(),
    title: z.string().min(5).max(100).optional(),
    comment: z.string().min(20).max(2000).optional(),
  }),
});

export const moderateReviewSchema = z.object({
  body: z.object({
    reason: z.string().optional(),
  }),
});

export const getReviewsSchema = z.object({
  query: z.object({
    page: z.string().regex(/^\d+$/).optional().transform(Number),
    limit: z.string().regex(/^\d+$/).optional().transform(Number),
    sort: z.enum(['newest', 'oldest', 'highest', 'lowest', 'relevant']).optional(),
    status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'HIDDEN']).optional(),
  }),
});
