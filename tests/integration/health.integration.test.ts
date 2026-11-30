import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { disconnectCache } from '../../src/lib/cache.js';
import { disconnectPrisma } from '../../src/lib/prisma.js';

const app = createApp();

describe('Health & Core Middleware Integration', () => {
  afterAll(async () => {
    await Promise.all([disconnectPrisma(), disconnectCache()]);
  });

  it('GET /api/health returns 200 with connected database status', async () => {
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      success: true,
      data: {
        status: 'ok',
        database: 'connected',
      },
    });
    expect(typeof res.body.data.uptime).toBe('number');
    expect(typeof res.body.data.timestamp).toBe('string');
  });

  it('GET /api/unknown returns 404 in unified error format', async () => {
    const res = await request(app).get('/api/unknown');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      success: false,
      error: {
        code: 'NOT_FOUND',
        message: 'Route GET /api/unknown not found',
      },
    });
  });

  it('POST with malformed JSON returns 400 BAD_REQUEST', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"malformed": ');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      success: false,
      error: {
        code: 'BAD_REQUEST',
        message: 'Malformed JSON in request body',
      },
    });
  });
});
