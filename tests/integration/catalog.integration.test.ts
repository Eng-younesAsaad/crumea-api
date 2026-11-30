import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createApp } from '../../src/app.js';
import { disconnectCache } from '../../src/lib/cache.js';
import { disconnectPrisma, prisma } from '../../src/lib/prisma.js';

const app = createApp();

const TEMP_USER_EMAIL = 'test.catalog.user@crumea.atelier';
const TEMP_USER_PASSWORD = 'CrumeaUser!2026';
const ADMIN_EMAIL = 'admin@crumea.atelier';
const ADMIN_PASSWORD = 'CrumeaAdmin!2026';
const TEMP_CATEGORY_SLUG = 'chocolaterie-confiserie-test';
const TEMP_PRODUCT_SLUG = 'praline-noisette-grand-cru-test';

const categoryDtoSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  slug: z.string(),
  productCount: z.number().int(),
});

const productDtoSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  slug: z.string(),
  priceCents: z.number().int(),
  price: z.number(),
  inStock: z.boolean(),
  categoryId: z.number().int(),
  category: z.string(),
  categorySlug: z.string(),
});

describe('Catalog (Categories & Products) Integration', () => {
  beforeAll(async () => {
    await prisma.product.deleteMany({ where: { slug: TEMP_PRODUCT_SLUG } });
    await prisma.category.deleteMany({ where: { slug: TEMP_CATEGORY_SLUG } });
    await prisma.user.deleteMany({ where: { email: TEMP_USER_EMAIL } });
  });

  afterAll(async () => {
    await prisma.product.deleteMany({ where: { slug: TEMP_PRODUCT_SLUG } });
    await prisma.category.deleteMany({ where: { slug: TEMP_CATEGORY_SLUG } });
    await prisma.user.deleteMany({ where: { email: TEMP_USER_EMAIL } });
    await prisma.refreshToken.deleteMany({});
    await Promise.all([disconnectPrisma(), disconnectCache()]);
  });

  it('lists seeded categories and products with filtering, sorting, and pagination', async () => {
    const catRes = await request(app).get('/api/categories');
    expect(catRes.status).toBe(200);
    const categories = z.array(categoryDtoSchema).safeParse(catRes.body.data);
    expect(categories.success).toBe(true);
    if (!categories.success) return;

    expect(categories.data).toHaveLength(4);
    const viennoiserie = categories.data.find((c) => c.slug === 'viennoiserie');
    expect(viennoiserie?.productCount).toBe(3);

    const listRes = await request(app).get('/api/products');
    expect(listRes.status).toBe(200);
    expect(listRes.body.meta).toEqual({
      page: 1,
      limit: 20,
      total: 8,
      totalPages: 1,
    });

    const searchRes = await request(app).get('/api/products?search=croissant');
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data).toHaveLength(1);

    const oosRes = await request(app).get('/api/products?inStock=false');
    expect(oosRes.status).toBe(200);
    expect(oosRes.body.data).toHaveLength(1);
    expect(oosRes.body.data[0].slug).toBe('miche-de-campagne-seigle-noix');

    const sortedRes = await request(app).get(
      '/api/products?minPrice=35&maxPrice=45&sort=price_asc',
    );
    expect(sortedRes.status).toBe(200);
    const sortedProducts = z.array(productDtoSchema).safeParse(sortedRes.body.data);
    expect(sortedProducts.success).toBe(true);
    if (!sortedProducts.success) return;

    expect(sortedProducts.data).toHaveLength(3);
    const first = sortedProducts.data[0];
    const second = sortedProducts.data[1];
    expect(
      first !== undefined && second !== undefined && first.priceCents <= second.priceCents,
    ).toBe(true);

    const badRangeRes = await request(app).get('/api/products?minPrice=50&maxPrice=10');
    expect(badRangeRes.status).toBe(400);

    if (first !== undefined) {
      const byIdRes = await request(app).get(`/api/products/${first.id}`);
      expect(byIdRes.status).toBe(200);
      expect(byIdRes.body.data.id).toBe(first.id);
    }

    const notFoundRes = await request(app).get('/api/products/99999');
    expect(notFoundRes.status).toBe(404);

    const invalidIdRes = await request(app).get('/api/products/abc');
    expect(invalidIdRes.status).toBe(400);
  });

  it('enforces RBAC (401/403) and executes Admin CRUD with FK conflict protection (409)', async () => {
    const unauthRes = await request(app).post('/api/categories').send({
      name: 'Unauthorized Category',
    });
    expect(unauthRes.status).toBe(401);

    const userReg = await request(app).post('/api/auth/register').send({
      fullName: 'Catalog Customer',
      email: TEMP_USER_EMAIL,
      password: TEMP_USER_PASSWORD,
    });
    expect(userReg.status).toBe(201);
    const userToken: string = userReg.body.data.accessToken;

    const forbiddenRes = await request(app)
      .post('/api/categories')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ name: 'Forbidden Category' });
    expect(forbiddenRes.status).toBe(403);

    const adminLogin = await request(app).post('/api/auth/login').send({
      email: ADMIN_EMAIL,
      password: ADMIN_PASSWORD,
    });
    expect(adminLogin.status).toBe(200);
    const adminToken: string = adminLogin.body.data.accessToken;

    const createCatRes = await request(app)
      .post('/api/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Chocolaterie & Confiserie Test',
        slug: TEMP_CATEGORY_SLUG,
      });
    expect(createCatRes.status).toBe(201);
    const tempCatId: number = createCatRes.body.data.id;

    const createProdRes = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Praliné Noisette Grand Cru Test',
        slug: TEMP_PRODUCT_SLUG,
        description: 'Hand-coated Piedmont hazelnut praliné bonbons finished with gold leaf.',
        priceCents: 2_450,
        image: '/images/products/praline-noisette-grand-cru.jpg',
        inStock: false,
        categoryId: tempCatId,
      });
    expect(createProdRes.status).toBe(201);
    expect(createProdRes.body.data.price).toBe(24.5);
    expect(createProdRes.body.data.inStock).toBe(false);
    const tempProdId: number = createProdRes.body.data.id;

    const patchProdRes = await request(app)
      .patch(`/api/products/${tempProdId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ priceCents: 2_600 });
    expect(patchProdRes.status).toBe(200);
    expect(patchProdRes.body.data.price).toBe(26);
    expect(patchProdRes.body.data.inStock).toBe(false);

    const deleteNonEmptyCatRes = await request(app)
      .delete(`/api/categories/${tempCatId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deleteNonEmptyCatRes.status).toBe(409);
    expect(deleteNonEmptyCatRes.body.error.message).toBe(
      'Cannot delete category with existing products',
    );

    const deleteProdRes = await request(app)
      .delete(`/api/products/${tempProdId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deleteProdRes.status).toBe(200);
    expect(deleteProdRes.body.data.deletedId).toBe(tempProdId);

    const deleteCatRes = await request(app)
      .delete(`/api/categories/${tempCatId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deleteCatRes.status).toBe(200);
    expect(deleteCatRes.body.data.deletedId).toBe(tempCatId);
  });
});
