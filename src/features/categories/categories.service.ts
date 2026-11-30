import { z } from 'zod';
import type { Prisma } from '../../generated/prisma/client.js';
import { ApiError } from '../../lib/api-error.js';
import { getCached, invalidateCacheByPrefix, setCached } from '../../lib/cache.js';
import {
  isForeignKeyConstraintError,
  isRecordNotFoundError,
  isUniqueConstraintError,
} from '../../lib/prisma-errors.js';
import { prisma } from '../../lib/prisma.js';
import { toSlug } from '../../lib/slug.js';
import type { CreateCategoryInput, UpdateCategoryInput } from './categories.schema.js';
import type { CategoryDTO, DeletedCategoryDTO } from './categories.types.js';

const CATEGORIES_CACHE_PREFIX = 'crumea:categories:';
const PRODUCTS_CACHE_PREFIX = 'crumea:products:';
const CATEGORIES_LIST_CACHE_KEY = 'crumea:categories:list';
const CATEGORIES_CACHE_TTL_SECONDS = 60;

const cachedCategoryListSchema: z.ZodType<CategoryDTO[]> = z.array(
  z.object({
    id: z.number().int(),
    name: z.string(),
    slug: z.string(),
    productCount: z.number().int(),
    createdAt: z.string(),
    updatedAt: z.string(),
  }),
);

const CATEGORY_WITH_COUNT_INCLUDE = {
  _count: {
    select: {
      products: true,
    },
  },
} satisfies Prisma.CategoryInclude;

type CategoryWithCountRow = Prisma.CategoryGetPayload<{
  include: typeof CATEGORY_WITH_COUNT_INCLUDE;
}>;

function toCategoryDTO(row: CategoryWithCountRow): CategoryDTO {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    productCount: row._count.products,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function invalidateCatalogCache(): Promise<void> {
  await Promise.all([
    invalidateCacheByPrefix(CATEGORIES_CACHE_PREFIX),
    invalidateCacheByPrefix(PRODUCTS_CACHE_PREFIX),
  ]);
}

export const categoriesService = {
  async listCategories(): Promise<CategoryDTO[]> {
    const cached = await getCached(CATEGORIES_LIST_CACHE_KEY, cachedCategoryListSchema);
    if (cached !== null) {
      return cached;
    }

    const rows = await prisma.category.findMany({
      orderBy: { name: 'asc' },
      include: CATEGORY_WITH_COUNT_INCLUDE,
    });

    const result = rows.map(toCategoryDTO);
    await setCached(CATEGORIES_LIST_CACHE_KEY, result, CATEGORIES_CACHE_TTL_SECONDS);

    return result;
  },

  async createCategory(input: CreateCategoryInput): Promise<CategoryDTO> {
    const derivedSlug = input.slug ?? toSlug(input.name);
    if (derivedSlug.length < 2) {
      throw ApiError.badRequest('Unable to derive a valid slug from category name');
    }

    try {
      const created = await prisma.category.create({
        data: {
          name: input.name,
          slug: derivedSlug,
        },
        include: CATEGORY_WITH_COUNT_INCLUDE,
      });

      await invalidateCatalogCache();
      return toCategoryDTO(created);
    } catch (error: unknown) {
      if (isUniqueConstraintError(error)) {
        throw ApiError.conflict('A category with this name or slug already exists');
      }
      throw error;
    }
  },

  async updateCategory(id: number, input: UpdateCategoryInput): Promise<CategoryDTO> {
    const data: Prisma.CategoryUpdateInput = {};
    if (input.name !== undefined) {
      data.name = input.name;
    }
    if (input.slug !== undefined) {
      data.slug = input.slug;
    }

    try {
      const updated = await prisma.category.update({
        where: { id },
        data,
        include: CATEGORY_WITH_COUNT_INCLUDE,
      });

      await invalidateCatalogCache();
      return toCategoryDTO(updated);
    } catch (error: unknown) {
      if (isRecordNotFoundError(error)) {
        throw ApiError.notFound('Category not found');
      }
      if (isUniqueConstraintError(error)) {
        throw ApiError.conflict('A category with this name or slug already exists');
      }
      throw error;
    }
  },

  async deleteCategory(id: number): Promise<DeletedCategoryDTO> {
    try {
      await prisma.category.delete({
        where: { id },
      });

      await invalidateCatalogCache();
      return { deletedId: id };
    } catch (error: unknown) {
      if (isRecordNotFoundError(error)) {
        throw ApiError.notFound('Category not found');
      }
      if (isForeignKeyConstraintError(error)) {
        throw ApiError.conflict('Cannot delete category with existing products');
      }
      throw error;
    }
  },
};
