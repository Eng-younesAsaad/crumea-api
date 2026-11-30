import type { Prisma } from '../../generated/prisma/client.js';
import { ApiError } from '../../lib/api-error.js';
import {
  isForeignKeyConstraintError,
  isRecordNotFoundError,
  isUniqueConstraintError,
} from '../../lib/prisma-errors.js';
import { prisma } from '../../lib/prisma.js';
import { toSlug } from '../../lib/slug.js';
import type { CreateCategoryInput, UpdateCategoryInput } from './categories.schema.js';
import type { CategoryDTO, DeletedCategoryDTO } from './categories.types.js';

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

export const categoriesService = {
  async listCategories(): Promise<CategoryDTO[]> {
    const rows = await prisma.category.findMany({
      orderBy: { name: 'asc' },
      include: CATEGORY_WITH_COUNT_INCLUDE,
    });

    return rows.map(toCategoryDTO);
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
