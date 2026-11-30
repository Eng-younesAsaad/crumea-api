import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import { env, isProduction } from '../config/env.config.js';
import { PrismaClient } from '../generated/prisma/client.js';

/**
 * Shared pg pool over the **pooled** Neon URL (`-pooler` host). Prisma Migrate uses the direct URL instead
 * (see prisma.config.ts).
 */
const pool = new pg.Pool({
  connectionString: env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});

// An idle client erroring (e.g. Neon closing an idle connection) must not crash the process.
pool.on('error', (error) => {
  console.error('⚠️  Unexpected PostgreSQL pool error:', error.message);
});

const adapter = new PrismaPg(pool);

export const prisma = new PrismaClient({
  adapter,
  log: isProduction ? ['error'] : ['warn', 'error'],
});

let disconnectPromise: Promise<void> | undefined;

/** Disconnects Prisma and ends the shared pg pool. Safe to call more than once. */
export function disconnectPrisma(): Promise<void> {
  disconnectPromise ??= (async () => {
    await prisma.$disconnect();
    if (!pool.ended) {
      await pool.end();
    }
  })();
  return disconnectPromise;
}
