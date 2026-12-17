import { z } from 'zod';

export const createCategorySchema = z.object({
  body: z.object({
    name: z.string().min(2),
    slug: z.string().min(2).regex(/^[a-z0-9-]+$/),
    description: z.string().optional(),
    parentId: z.string().nullable().optional(),
    image: z.string().url().optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().optional()
  })
});

export const updateCategorySchema = z.object({
  body: z.object({
    name: z.string().min(2).optional(),
    slug: z.string().min(2).regex(/^[a-z0-9-]+$/).optional(),
    description: z.string().optional(),
    parentId: z.string().nullable().optional(),
    image: z.string().url().optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().optional()
  })
});
