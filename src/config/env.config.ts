import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ quiet: true });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CORS_ORIGIN: z.string().url().default('http://localhost:3000'),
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
