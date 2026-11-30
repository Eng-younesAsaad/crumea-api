import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ quiet: true });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CORS_ORIGIN: z.string().url().default('http://localhost:3000'),
  /** Pooled Neon connection (`-pooler` host) — runtime Prisma client via `@prisma/adapter-pg`. */
  DATABASE_URL: z.string().url(),
  /** Direct Neon connection (no `-pooler`) — Prisma Migrate via `prisma.config.ts`. */
  DATABASE_URL_UNPOOLED: z.string().url(),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_ACCESS_EXPIRES_IN: z.string().min(2).default('15m'),
  JWT_REFRESH_EXPIRES_DAYS: z.coerce.number().int().min(1).max(30).default(7),
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  /** Optional Redis URL for response caching; when omitted, the cache layer is a pure no-op. */
  REDIS_URL: z.string().url().optional(),
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const result = envSchema.safeParse(process.env);

  if (!result.success) {
    const lines = result.error.issues.map((issue) => {
      const field = issue.path.map(String).join('.') || '(root)';
      return `  - ${field}: ${issue.message}`;
    });
    console.error(`❌ Invalid environment configuration:\n${lines.join('\n')}`);
    process.exit(1);
  }

  return result.data;
}

export const env: Readonly<Env> = Object.freeze(loadEnv());

export const isProduction = env.NODE_ENV === 'production';
