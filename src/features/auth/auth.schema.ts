import { z } from 'zod';

export const REFRESH_TOKEN_COOKIE_NAME = 'crumea_refresh_token';

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number');

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2).max(80),
    email: z.string().trim().toLowerCase().email(),
    password: passwordSchema,
  })
  .strict();

export type RegisterInput = z.output<typeof registerSchema>;

export const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email(),
    password: z.string().min(1).max(72),
  })
  .strict();

export type LoginInput = z.output<typeof loginSchema>;

export const accessTokenPayloadSchema = z.object({
  sub: z.string().uuid(),
  role: z.enum(['USER', 'ADMIN']),
});

const refreshCookieJarSchema = z.object({
  [REFRESH_TOKEN_COOKIE_NAME]: z.string().min(1).optional(),
});

export function extractRefreshTokenCookie(cookies: unknown): string | undefined {
  const result = refreshCookieJarSchema.safeParse(cookies);
  if (!result.success) {
    return undefined;
  }
  return result.data[REFRESH_TOKEN_COOKIE_NAME];
}
