import { z } from 'zod';

export const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const categoryIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export type CategoryIdParam = z.output<typeof categoryIdParamSchema>;

const categoryFieldsSchema = z
  .object({
    name: z.string().trim().min(2).max(60),
    slug: z
      .string()
      .trim()
      .min(2)
      .max(80)
      .regex(SLUG_REGEX, 'Slug must be lowercase kebab-case')
      .optional(),
  })
  .strict();

export const createCategorySchema = categoryFieldsSchema;

export type CreateCategoryInput = z.output<typeof createCategorySchema>;

export const updateCategorySchema = categoryFieldsSchema
  .partial()
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided',
  });

export type UpdateCategoryInput = z.output<typeof updateCategorySchema>;
