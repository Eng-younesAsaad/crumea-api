import 'dotenv/config';
import { defineConfig } from 'prisma/config';
import { z } from 'zod';

/**
 * Prisma CLI configuration (Prisma 7+).
 * Migrations MUST use the direct (unpooled) Neon connection: PgBouncer (`-pooler`) breaks the advisory
 * locks / prepared statements Prisma Migrate relies on. The runtime client uses the pooled DATABASE_URL
 * via @prisma/adapter-pg (see src/lib/prisma.ts).
 *
 * The URL is optional here so `prisma generate` works without database credentials (e.g. in CI);
 * commands that actually connect (migrate, studio) fail clearly when it is missing.
 */
const cliEnvSchema = z.object({
  DATABASE_URL_UNPOOLED: z.string().url().optional(),
});

const cliEnv = cliEnvSchema.safeParse(process.env);

if (!cliEnv.success) {
  throw new Error(`Invalid Prisma CLI environment: ${z.prettifyError(cliEnv.error)}`);
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: cliEnv.data.DATABASE_URL_UNPOOLED ?? '',
  },
});
