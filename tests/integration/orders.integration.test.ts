import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createApp } from '../../src/app.js';
import { disconnectCache } from '../../src/lib/cache.js';
import { disconnectPrisma, prisma } from '../../src/lib/prisma.js';

const app = createApp();

const USER_A_EMAIL = 'test.orders.usera@crumea.atelier';
const USER_B_EMAIL = 'test.orders.userb@crumea.atelier';
const USER_PASSWORD = 'CrumeaUser!2026';
const ADMIN_EMAIL = 'admin@crumea.atelier';
const ADMIN_PASSWORD = 'CrumeaAdmin!2026';
const TEST_NEWSLETTER_EMAIL = 'test.newsletter.suite@crumea.atelier';

const BASE_CUSTOMER = {
  fullName: 'Éléonore Beaumont',
  email: 'eleonore.beaumont@crumea.atelier',
  phone: '+33 1 42 68 55 00',
  address: '24 Rue du Faubourg Saint-Honoré',
  city: 'Paris',
  postalCode: '75008',
  deliveryMethod: 'standard',
  paymentMethod: 'card',
  notes: 'Leave with concierge please.',
};

const catalogProductSchema = z.object({
  id: z.number().int(),
  slug: z.string(),
  name: z.string(),
});

describe('Orders & Newsletter Integration', () => {
  beforeAll(async () => {
    await prisma.order.deleteMany({});
    await prisma.newsletterSubscriber.deleteMany({
      where: { email: TEST_NEWSLETTER_EMAIL },
    });
    await prisma.user.deleteMany({
      where: { email: { in: [USER_A_EMAIL, USER_B_EMAIL] } },
    });
  });

  afterAll(async () => {
    await prisma.order.deleteMany({});
    await prisma.newsletterSubscriber.deleteMany({
      where: { email: TEST_NEWSLETTER_EMAIL },
    });
    await prisma.user.deleteMany({
      where: { email: { in: [USER_A_EMAIL, USER_B_EMAIL] } },
    });
    await prisma.refreshToken.deleteMany({});
    await Promise.all([disconnectPrisma(), disconnectCache()]);
  });

  it('rejects client-injected price, computes guest checkout totals (<$50, >=$50, express), and rejects out-of-stock items', async () => {
    const prodsRes = await request(app).get('/api/products');
    expect(prodsRes.status).toBe(200);
    const parsedProds = z.array(catalogProductSchema).safeParse(prodsRes.body.data);
    expect(parsedProds.success).toBe(true);
    if (!parsedProds.success) return;

    const croissant = parsedProds.data.find((p) => p.slug === 'croissant-au-beurre-aop');
    const tarte = parsedProds.data.find((p) => p.slug === 'tarte-au-citron-meringuee');
    const oosLoaf = parsedProds.data.find((p) => p.slug === 'miche-de-campagne-seigle-noix');
    expect(croissant !== undefined && tarte !== undefined && oosLoaf !== undefined).toBe(true);
    if (croissant === undefined || tarte === undefined || oosLoaf === undefined) {
      return;
    }

    // 1. Client-injected price -> 400 VALIDATION_ERROR
    const injectedRes = await request(app)
      .post('/api/orders')
      .send({
        items: [{ productId: croissant.id, qty: 1, price: 1 }],
        customer: BASE_CUSTOMER,
      });
    expect(injectedRes.status).toBe(400);
    expect(injectedRes.body.error.code).toBe('VALIDATION_ERROR');

    // 2. Guest checkout <$50 standard (2x $4.50 = $9.00 -> $5.00 shipping + $0.72 tax = $14.72)
    const under50Res = await request(app)
      .post('/api/orders')
      .send({
        items: [
          { productId: croissant.id, qty: 1 },
          { productId: croissant.id, qty: 1 },
        ],
        customer: BASE_CUSTOMER,
      });
    expect(under50Res.status).toBe(201);
    expect(under50Res.body.data.subtotalCents).toBe(900);
    expect(under50Res.body.data.shippingCents).toBe(500);
    expect(under50Res.body.data.taxCents).toBe(72);
    expect(under50Res.body.data.totalCents).toBe(1_472);
    expect(under50Res.body.data.total).toBe(14.72);

    // 3. Guest checkout >=$50 standard (2x $38.00 = $76.00 -> $0.00 shipping + $6.08 tax = $82.08)
    const over50Res = await request(app)
      .post('/api/orders')
      .send({
        items: [{ productId: tarte.id, qty: 2 }],
        customer: BASE_CUSTOMER,
      });
    expect(over50Res.status).toBe(201);
    expect(over50Res.body.data.subtotalCents).toBe(7_600);
    expect(over50Res.body.data.shippingCents).toBe(0);
    expect(over50Res.body.data.taxCents).toBe(608);
    expect(over50Res.body.data.totalCents).toBe(8_208);

    // 4. Guest checkout express (1x $4.50 -> $15.00 shipping + $0.36 tax = $19.86)
    const expressRes = await request(app)
      .post('/api/orders')
      .send({
        items: [{ productId: croissant.id, qty: 1 }],
        customer: {
          ...BASE_CUSTOMER,
          deliveryMethod: 'express',
          paymentMethod: 'cod',
        },
      });
    expect(expressRes.status).toBe(201);
    expect(expressRes.body.data.shippingCents).toBe(1_500);
    expect(expressRes.body.data.totalCents).toBe(1_986);

    // 5. Out-of-stock product -> 409 CONFLICT
    const oosRes = await request(app)
      .post('/api/orders')
      .send({
        items: [{ productId: oosLoaf.id, qty: 1 }],
        customer: BASE_CUSTOMER,
      });
    expect(oosRes.status).toBe(409);
    expect(oosRes.body.error.code).toBe('CONFLICT');
  });

  it('enforces order ownership (User A /me, User B 403, Admin 200) and status lifecycle (DELIVERED -> 409)', async () => {
    const prodsRes = await request(app).get('/api/products');
    const parsedProds = z.array(catalogProductSchema).safeParse(prodsRes.body.data);
    expect(parsedProds.success).toBe(true);
    if (!parsedProds.success) return;
    const croissant = parsedProds.data.find((p) => p.slug === 'croissant-au-beurre-aop');
    expect(croissant !== undefined).toBe(true);
    if (croissant === undefined) return;

    const regA = await request(app).post('/api/auth/register').send({
      fullName: 'User A',
      email: USER_A_EMAIL,
      password: USER_PASSWORD,
    });
    expect(regA.status).toBe(201);
    const tokenA: string = regA.body.data.accessToken;

    const regB = await request(app).post('/api/auth/register').send({
      fullName: 'User B',
      email: USER_B_EMAIL,
      password: USER_PASSWORD,
    });
    expect(regB.status).toBe(201);
    const tokenB: string = regB.body.data.accessToken;

    const createRes = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        items: [{ productId: croissant.id, qty: 2 }],
        customer: BASE_CUSTOMER,
      });
    expect(createRes.status).toBe(201);
    const orderId: string = createRes.body.data.id;

    const myOrdersRes = await request(app)
      .get('/api/orders/me')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(myOrdersRes.status).toBe(200);
    expect(myOrdersRes.body.data).toHaveLength(1);
    expect(myOrdersRes.body.data[0].id).toBe(orderId);

    const userBReadRes = await request(app)
      .get(`/api/orders/${orderId}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(userBReadRes.status).toBe(403);

    const adminLogin = await request(app).post('/api/auth/login').send({
      email: ADMIN_EMAIL,
      password: ADMIN_PASSWORD,
    });
    expect(adminLogin.status).toBe(200);
    const adminToken: string = adminLogin.body.data.accessToken;

    const adminListRes = await request(app)
      .get('/api/orders')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminListRes.status).toBe(200);
    expect(adminListRes.body.meta.total).toBeGreaterThanOrEqual(1);

    const toConfirmed = await request(app)
      .patch(`/api/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'CONFIRMED' });
    expect(toConfirmed.status).toBe(200);
    expect(toConfirmed.body.data.status).toBe('CONFIRMED');

    const toDelivered = await request(app)
      .patch(`/api/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'DELIVERED' });
    expect(toDelivered.status).toBe(200);
    expect(toDelivered.body.data.status).toBe('DELIVERED');

    const mutateDelivered = await request(app)
      .patch(`/api/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'CANCELLED' });
    expect(mutateDelivered.status).toBe(409);
  });

  it('handles idempotent newsletter subscription (201 on new, 200 on repeat)', async () => {
    const firstSub = await request(app)
      .post('/api/newsletter/subscribe')
      .send({ email: `  ${TEST_NEWSLETTER_EMAIL.toUpperCase()} ` });
    expect(firstSub.status).toBe(201);
    expect(firstSub.body.data).toEqual({
      email: TEST_NEWSLETTER_EMAIL,
      subscribed: true,
      alreadySubscribed: false,
    });

    const repeatSub = await request(app)
      .post('/api/newsletter/subscribe')
      .send({ email: TEST_NEWSLETTER_EMAIL });
    expect(repeatSub.status).toBe(200);
    expect(repeatSub.body.data).toEqual({
      email: TEST_NEWSLETTER_EMAIL,
      subscribed: true,
      alreadySubscribed: true,
    });
  });
});
