import { z } from 'zod';
import { SLUG_REGEX } from '../categories/categories.schema.js';

export const productIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export type ProductIdParam = z.output<typeof productIdParamSchema>;

export const productQuerySchema = z
  .object({
    search: z.string().trim().min(1).max(100).optional(),
    category: z.string().trim().min(1).max(80).optional(),
    inStock: z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional(),
    minPrice: z.coerce.number().min(0).optional(),
    maxPrice: z.coerce.number().min(0).optional(),
    sort: z.enum(['newest', 'price_asc', 'price_desc', 'name_asc']).default('newest'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .refine(
    (data) =>
      data.minPrice === undefined || data.maxPrice === undefined || data.minPrice <= data.maxPrice,
    {
      message: 'minPrice must be less than or equal to maxPrice',
      path: ['minPrice'],
    },
  );

export type ProductQueryInput = z.output<typeof productQuerySchema>;

const imagePathOrUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(500)
  .refine(
    (value) => value.startsWith('/') || value.startsWith('http://') || value.startsWith('https://'),
    {
      message: 'Image must be a relative path or http(s) URL',
    },
  );

const productEditableFields = {
  name: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(140)
    .regex(SLUG_REGEX, 'Slug must be lowercase kebab-case')
    .optional(),
  description: z.string().trim().min(10).max(1000),
  priceCents: z.number().int().positive().max(10_000_000),
  image: imagePathOrUrlSchema,
  categoryId: z.number().int().positive(),
};

export const createProductSchema = z
  .object({
    ...productEditableFields,
    inStock: z.boolean().default(true),
  })
  .strict();

export type CreateProductInput = z.output<typeof createProductSchema>;

export const updateProductSchema = z
  .object({
    ...productEditableFields,
    inStock: z.boolean(),
  })
  .partial()
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided',
  });

export type UpdateProductInput = z.output<typeof updateProductSchema>;
