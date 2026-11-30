import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { disconnectCache } from '../../src/lib/cache.js';
import { disconnectPrisma, prisma } from '../../src/lib/prisma.js';

const app = createApp();
const TEST_EMAIL = 'test.auth.suite@crumea.atelier';
const TEST_PASSWORD = 'CrumeaUser!2026';

function extractSetCookieHeader(headers: unknown): string {
  if (typeof headers !== 'object' || headers === null || !('set-cookie' in headers)) {
    return '';
  }
  const raw = headers['set-cookie'];
  if (Array.isArray(raw)) {
    return raw.map(String).join('; ');
  }
  return typeof raw === 'string' ? raw : '';
}

function extractRefreshCookieValue(headers: unknown): string {
  const cookieHeader = extractSetCookieHeader(headers);
  const match = /crumea_refresh_token=([^;]*)/.exec(cookieHeader);
  return match?.[1] ?? '';
}

describe('Auth Integration', () => {
  beforeAll(async () => {
    await prisma.user.deleteMany({ where: { email: TEST_EMAIL } });
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: TEST_EMAIL } });
    await prisma.refreshToken.deleteMany({});
    await Promise.all([disconnectPrisma(), disconnectCache()]);
  });

  it('rejects role injection on POST /api/auth/register with 400 VALIDATION_ERROR', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Privilege Escalator',
      email: TEST_EMAIL,
      password: TEST_PASSWORD,
      role: 'ADMIN',
    });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('registers a new user (201), sets HttpOnly refresh cookie, omits passwordHash, and rejects duplicates (409)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        fullName: 'Camille Laurent',
        email: `  ${TEST_EMAIL.toUpperCase()} `,
        password: TEST_PASSWORD,
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.email).toBe(TEST_EMAIL);
    expect(res.body.data.user.role).toBe('USER');
    expect('passwordHash' in res.body.data.user).toBe(false);
    expect(typeof res.body.data.accessToken).toBe('string');

    const setCookie = extractSetCookieHeader(res.headers);
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('Path=/api/auth');
    expect(extractRefreshCookieValue(res.headers)).toMatch(/^[0-9a-f]{128}$/);

    const dupRes = await request(app).post('/api/auth/register').send({
      fullName: 'Camille Laurent',
      email: TEST_EMAIL,
      password: TEST_PASSWORD,
    });

    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('CONFLICT');
  });

  it('authenticates GET /api/auth/me with Bearer token (200) and rejects missing token (401)', async () => {
    const loginRes = await request(app).post('/api/auth/login').send({
      email: TEST_EMAIL,
      password: TEST_PASSWORD,
    });
    expect(loginRes.status).toBe(200);
    const accessToken: string = loginRes.body.data.accessToken;

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe(TEST_EMAIL);
    expect('passwordHash' in meRes.body.data.user).toBe(false);

    const unauthRes = await request(app).get('/api/auth/me');
    expect(unauthRes.status).toBe(401);
    expect(unauthRes.body.error.code).toBe('UNAUTHORIZED');
  });

  it('returns 401 on wrong password and rotates refresh tokens with reuse detection and logout', async () => {
    const badLogin = await request(app).post('/api/auth/login').send({
      email: TEST_EMAIL,
      password: 'WrongPassword123',
    });
    expect(badLogin.status).toBe(401);
    expect(badLogin.body.error.message).toBe('Invalid email or password');

    const loginRes = await request(app).post('/api/auth/login').send({
      email: TEST_EMAIL,
      password: TEST_PASSWORD,
    });
    expect(loginRes.status).toBe(200);
    const initialRefresh = extractRefreshCookieValue(loginRes.headers);
    expect(initialRefresh).toHaveLength(128);

    // Rotate refresh token
    const refreshRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `crumea_refresh_token=${initialRefresh}`);
    expect(refreshRes.status).toBe(200);
    const rotatedRefresh = extractRefreshCookieValue(refreshRes.headers);
    expect(rotatedRefresh).toHaveLength(128);
    expect(rotatedRefresh).not.toBe(initialRefresh);

    // Reuse detection: replaying initialRefresh returns 401 and revokes rotatedRefresh in the same family
    const replayRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `crumea_refresh_token=${initialRefresh}`);
    expect(replayRes.status).toBe(401);

    const familyRevokedRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `crumea_refresh_token=${rotatedRefresh}`);
    expect(familyRevokedRes.status).toBe(401);

    // Fresh login -> logout revokes token and clears cookie
    const secondLogin = await request(app).post('/api/auth/login').send({
      email: TEST_EMAIL,
      password: TEST_PASSWORD,
    });
    const logoutCandidate = extractRefreshCookieValue(secondLogin.headers);

    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', `crumea_refresh_token=${logoutCandidate}`);
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.body.data.loggedOut).toBe(true);
    expect(extractSetCookieHeader(logoutRes.headers)).toContain('crumea_refresh_token=;');

    const afterLogoutRes = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `crumea_refresh_token=${logoutCandidate}`);
    expect(afterLogoutRes.status).toBe(401);
  });
});
