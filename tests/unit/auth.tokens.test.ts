import { describe, expect, it } from 'vitest';
import {
  generateRefreshToken,
  hashRefreshToken,
  signAccessToken,
  verifyAccessToken,
} from '../../src/features/auth/auth.tokens.js';

describe('auth.tokens', () => {
  it('signs and verifies an HS256 access token round-trip', async () => {
    const userId = '550e8400-e29b-41d4-a716-446655440000';
    const token = await signAccessToken({ userId, role: 'ADMIN' });

    expect(typeof token).toBe('string');
    expect(token.split('.')).toHaveLength(3);

    const verified = await verifyAccessToken(token);
    expect(verified).toEqual({
      userId,
      role: 'ADMIN',
    });
  });

  it('rejects a tampered or malformed access token', async () => {
    const userId = '550e8400-e29b-41d4-a716-446655440000';
    const token = await signAccessToken({ userId, role: 'USER' });
    const tampered = `${token.slice(0, -4)}xxxx`;

    await expect(verifyAccessToken(tampered)).rejects.toThrow('Invalid or expired access token');
    await expect(verifyAccessToken('not-a-jwt')).rejects.toThrow('Invalid or expired access token');
  });

  it('generates 128-char hex refresh tokens and hashes them deterministically with SHA-256', () => {
    const raw1 = generateRefreshToken();
    const raw2 = generateRefreshToken();

    expect(raw1).toMatch(/^[0-9a-f]{128}$/);
    expect(raw2).toMatch(/^[0-9a-f]{128}$/);
    expect(raw1).not.toBe(raw2);

    const hash1a = hashRefreshToken(raw1);
    const hash1b = hashRefreshToken(raw1);
    const hash2 = hashRefreshToken(raw2);

    expect(hash1a).toMatch(/^[0-9a-f]{64}$/);
    expect(hash1a).toBe(hash1b);
    expect(hash1a).not.toBe(hash2);
  });
});
