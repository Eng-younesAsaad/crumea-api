import { z } from 'zod';
import type { Prisma } from '../../generated/prisma/client.js';
import { ApiError } from '../../lib/api-error.js';
import { getCached, invalidateCacheByPrefix, setCached } from '../../lib/cache.js';
import { isRecordNotFoundError, isUniqueConstraintError } from '../../lib/prisma-errors.js';
import { prisma } from '../../lib/prisma.js';
import { toSlug } from '../../lib/slug.js';
import type {
  CreateProductInput,
  ProductQueryInput,
  UpdateProductInput,
} from './products.schema.js';
import type { DeletedProductDTO, PaginatedProductsResult, ProductDTO } from './products.types.js';

const CATEGORIES_CACHE_PREFIX = 'crumea:categories:';
const PRODUCTS_CACHE_PREFIX = 'crumea:products:';
const PRODUCTS_CACHE_TTL_SECONDS = 60;

const cachedPaginatedProductsSchema: z.ZodType<PaginatedProductsResult> = z.object({
  items: z.array(
    z.object({
      id: z.number().int(),
      name: z.string(),
      slug: z.string(),
      description: z.string(),
      priceCents: z.number().int(),
      price: z.number(),
      image: z.string(),
      inStock: z.boolean(),
      categoryId: z.number().int(),
      category: z.string(),
      categorySlug: z.string(),
      createdAt: z.string(),
      updatedAt: z.string(),
    }),
  ),
  meta: z.object({
    page: z.number().int(),
    limit: z.number().int(),
    total: z.number().int(),
    totalPages: z.number().int(),
  }),
});

function buildProductsListCacheKey(query: ProductQueryInput): string {
  const parts = [
    `page=${query.page}`,
    `limit=${query.limit}`,
    `sort=${query.sort}`,
    `category=${query.category ?? ''}`,
    `inStock=${query.inStock === undefined ? '' : String(query.inStock)}`,
    `minPrice=${query.minPrice ?? ''}`,
    `maxPrice=${query.maxPrice ?? ''}`,
    `search=${query.search ?? ''}`,
  ];
  return `${PRODUCTS_CACHE_PREFIX}list:${parts.join('&')}`;
}

async function invalidateCatalogCache(): Promise<void> {
  await Promise.all([
    invalidateCacheByPrefix(PRODUCTS_CACHE_PREFIX),
    invalidateCacheByPrefix(CATEGORIES_CACHE_PREFIX),
  ]);
}

const PRODUCT_WITH_CATEGORY_INCLUDE = {
  category: {
    select: {
      id: true,
      name: true,
      slug: true,
    },
  },
} satisfies Prisma.ProductInclude;

type ProductWithCategoryRow = Prisma.ProductGetPayload<{
  include: typeof PRODUCT_WITH_CATEGORY_INCLUDE;
}>;

export function toProductDTO(row: ProductWithCategoryRow): ProductDTO {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    priceCents: row.priceCents,
    price: Number((row.priceCents / 100).toFixed(2)),
    image: row.image,
    inStock: row.inStock,
    categoryId: row.categoryId,
    category: row.category.name,
    categorySlug: row.category.slug,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function buildProductWhere(query: ProductQueryInput): Prisma.ProductWhereInput {
  const where: Prisma.ProductWhereInput = {};
  const andConditions: Prisma.ProductWhereInput[] = [];

  if (query.search !== undefined) {
    andConditions.push({
      OR: [
        { name: { contains: query.search, mode: 'insensitive' } },
        { description: { contains: query.search, mode: 'insensitive' } },
      ],
    });
  }

  if (query.category !== undefined) {
    andConditions.push({
      category: {
        OR: [
          { slug: { equals: query.category, mode: 'insensitive' } },
          { name: { equals: query.category, mode: 'insensitive' } },
        ],
      },
    });
  }

  if (query.inStock !== undefined) {
    where.inStock = query.inStock;
  }

  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    const priceFilter: Prisma.IntFilter = {};
    if (query.minPrice !== undefined) {
      priceFilter.gte = Math.round(query.minPrice * 100);
    }
    if (query.maxPrice !== undefined) {
      priceFilter.lte = Math.round(query.maxPrice * 100);
    }
    where.priceCents = priceFilter;
  }

  if (andConditions.length > 0) {
    where.AND = andConditions;
  }

  return where;
}

function buildProductOrderBy(
  sort: ProductQueryInput['sort'],
): Prisma.ProductOrderByWithRelationInput[] {
  switch (sort) {
    case 'price_asc':
      return [{ priceCents: 'asc' }, { id: 'asc' }];
    case 'price_desc':
      return [{ priceCents: 'desc' }, { id: 'asc' }];
    case 'name_asc':
      return [{ name: 'asc' }, { id: 'asc' }];
    case 'newest':
      return [{ createdAt: 'desc' }, { id: 'desc' }];
  }
}

async function ensureCategoryExists(categoryId: number): Promise<void> {
  const category = await prisma.category.findUnique({
    where: { id: categoryId },
    select: { id: true },
  });

  if (category === null) {
    throw ApiError.notFound('Category not found');
  }
}

export const productsService = {
  async listProducts(query: ProductQueryInput): Promise<PaginatedProductsResult> {
    const cacheKey = buildProductsListCacheKey(query);
    const cached = await getCached(cacheKey, cachedPaginatedProductsSchema);
    if (cached !== null) {
      return cached;
    }

    const where = buildProductWhere(query);
    const orderBy = buildProductOrderBy(query.sort);
    const skip = (query.page - 1) * query.limit;
    const take = query.limit;

    const [rows, total] = await Promise.all([
      prisma.product.findMany({
        where,
        include: PRODUCT_WITH_CATEGORY_INCLUDE,
        orderBy,
        skip,
        take,
      }),
      prisma.product.count({ where }),
    ]);

    const totalPages = total === 0 ? 0 : Math.ceil(total / query.limit);

    const result: PaginatedProductsResult = {
      items: rows.map(toProductDTO),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
      },
    };

    await setCached(cacheKey, result, PRODUCTS_CACHE_TTL_SECONDS);
    return result;
  },

  async getProductById(id: number): Promise<ProductDTO> {
    const row = await prisma.product.findUnique({
      where: { id },
      include: PRODUCT_WITH_CATEGORY_INCLUDE,
    });

    if (row === null) {
      throw ApiError.notFound('Product not found');
    }

    return toProductDTO(row);
  },

  async createProduct(input: CreateProductInput): Promise<ProductDTO> {
    await ensureCategoryExists(input.categoryId);

    const derivedSlug = input.slug ?? toSlug(input.name);
    if (derivedSlug.length < 2) {
      throw ApiError.badRequest('Unable to derive a valid slug from product name');
    }

    try {
      const created = await prisma.product.create({
        data: {
          name: input.name,
          slug: derivedSlug,
          description: input.description,
          priceCents: input.priceCents,
          image: input.image,
          inStock: input.inStock,
          categoryId: input.categoryId,
        },
        include: PRODUCT_WITH_CATEGORY_INCLUDE,
      });

      await invalidateCatalogCache();
      return toProductDTO(created);
    } catch (error: unknown) {
      if (isUniqueConstraintError(error)) {
        throw ApiError.conflict('A product with this slug already exists');
      }
      throw error;
    }
  },

  async updateProduct(id: number, input: UpdateProductInput): Promise<ProductDTO> {
    if (input.categoryId !== undefined) {
      await ensureCategoryExists(input.categoryId);
    }

    const data: Prisma.ProductUncheckedUpdateInput = {};
    if (input.name !== undefined) {
      data.name = input.name;
    }
    if (input.slug !== undefined) {
      data.slug = input.slug;
    }
    if (input.description !== undefined) {
      data.description = input.description;
    }
    if (input.priceCents !== undefined) {
      data.priceCents = input.priceCents;
    }
    if (input.image !== undefined) {
      data.image = input.image;
    }
    if (input.inStock !== undefined) {
      data.inStock = input.inStock;
    }
    if (input.categoryId !== undefined) {
      data.categoryId = input.categoryId;
    }

    try {
      const updated = await prisma.product.update({
        where: { id },
        data,
        include: PRODUCT_WITH_CATEGORY_INCLUDE,
      });

      await invalidateCatalogCache();
      return toProductDTO(updated);
    } catch (error: unknown) {
      if (isRecordNotFoundError(error)) {
        throw ApiError.notFound('Product not found');
      }
      if (isUniqueConstraintError(error)) {
        throw ApiError.conflict('A product with this slug already exists');
      }
      throw error;
    }
  },

  async deleteProduct(id: number): Promise<DeletedProductDTO> {
    try {
      await prisma.product.delete({
        where: { id },
      });

      await invalidateCatalogCache();
      return { deletedId: id };
    } catch (error: unknown) {
      if (isRecordNotFoundError(error)) {
        throw ApiError.notFound('Product not found');
      }
      throw error;
    }
  },
};
