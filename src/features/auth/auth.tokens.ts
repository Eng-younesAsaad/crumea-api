import crypto from 'node:crypto';
import type { CookieOptions, Response } from 'express';
import { SignJWT, jwtVerify } from 'jose';
import { env } from '../../config/env.config.js';
import { ApiError } from '../../lib/api-error.js';
import { REFRESH_TOKEN_COOKIE_NAME, accessTokenPayloadSchema } from './auth.schema.js';
import type { AuthContext } from './auth.types.js';

const MS_PER_DAY = 24 * 60 * 60 * 1_000;
const accessSecretKey = new TextEncoder().encode(env.JWT_ACCESS_SECRET);

export async function signAccessToken(auth: AuthContext): Promise<string> {
  return new SignJWT({ role: auth.role })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(auth.userId)
    .setIssuedAt()
    .setExpirationTime(env.JWT_ACCESS_EXPIRES_IN)
    .sign(accessSecretKey);
}

export async function verifyAccessToken(token: string): Promise<AuthContext> {
  let payload: unknown;
  try {
    const verified = await jwtVerify(token, accessSecretKey, {
      algorithms: ['HS256'],
    });
    payload = verified.payload;
  } catch {
    throw ApiError.unauthorized('Invalid or expired access token');
  }

  const parsed = accessTokenPayloadSchema.safeParse(payload);
  if (!parsed.success) {
    throw ApiError.unauthorized('Invalid access token payload');
  }

  return {
    userId: parsed.data.sub,
    role: parsed.data.role,
  };
}

export function generateRefreshToken(): string {
  return crypto.randomBytes(64).toString('hex');
}

export function hashRefreshToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function getRefreshTokenMaxAgeMs(): number {
  return env.JWT_REFRESH_EXPIRES_DAYS * MS_PER_DAY;
}

export function getRefreshTokenExpiresAt(now: Date = new Date()): Date {
  return new Date(now.getTime() + getRefreshTokenMaxAgeMs());
}

function getBaseRefreshCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production' || env.COOKIE_SAME_SITE === 'none',
    sameSite: env.COOKIE_SAME_SITE,
    path: '/api/auth',
  };
}

export function setRefreshCookie(res: Response, rawToken: string): void {
  res.cookie(REFRESH_TOKEN_COOKIE_NAME, rawToken, {
    ...getBaseRefreshCookieOptions(),
    maxAge: getRefreshTokenMaxAgeMs(),
  });
}

export function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_TOKEN_COOKIE_NAME, getBaseRefreshCookieOptions());
}
