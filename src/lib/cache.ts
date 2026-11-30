import { Redis } from 'ioredis';
import type { z } from 'zod';
import { env } from '../config/env.config.js';

const DEFAULT_CACHE_TTL_SECONDS = 60;

function createRedisClient(redisUrl: string | undefined): Redis | null {
  if (redisUrl === undefined) {
    return null;
  }

  const client = new Redis(redisUrl, {
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    lazyConnect: true,
  });

  client.on('error', (error: Error) => {
    console.warn('⚠️  Redis cache error (failing open):', error.message);
  });

  return client;
}

const redisClient = createRedisClient(env.REDIS_URL);

async function ensureConnected(client: Redis): Promise<void> {
  if (client.status === 'wait') {
    await client.connect();
  }
}

export async function getCached<T>(key: string, schema: z.ZodType<T>): Promise<T | null> {
  if (redisClient === null) {
    return null;
  }

  try {
    await ensureConnected(redisClient);
    const raw = await redisClient.get(key);
    if (raw === null) {
      return null;
    }

    const parsedJson: unknown = JSON.parse(raw);
    const validated = schema.safeParse(parsedJson);
    if (!validated.success) {
      return null;
    }

    return validated.data;
  } catch {
    return null;
  }
}

export async function setCached(
  key: string,
  value: unknown,
  ttlSeconds = DEFAULT_CACHE_TTL_SECONDS,
): Promise<void> {
  if (redisClient === null) {
    return;
  }

  try {
    await ensureConnected(redisClient);
    await redisClient.set(key, JSON.stringify(value), 'EX', ttlSeconds);
  } catch {
    // Fail-open when Redis is unreachable
  }
}

export async function invalidateCacheByPrefix(prefix: string): Promise<void> {
  if (redisClient === null) {
    return;
  }

  try {
    await ensureConnected(redisClient);
    let cursor = '0';
    do {
      const [nextCursor, keys] = await redisClient.scan(
        cursor,
        'MATCH',
        `${prefix}*`,
        'COUNT',
        100,
      );
      cursor = nextCursor;
      if (keys.length > 0) {
        await redisClient.del(...keys);
      }
    } while (cursor !== '0');
  } catch {
    // Fail-open when Redis is unreachable
  }
}

let disconnectCachePromise: Promise<void> | undefined;

export function disconnectCache(): Promise<void> {
  if (redisClient === null) {
    return Promise.resolve();
  }

  disconnectCachePromise ??= (async () => {
    if (redisClient.status === 'end' || redisClient.status === 'wait') {
      return;
    }
    try {
      await redisClient.quit();
    } catch {
      redisClient.disconnect();
    }
  })();

  return disconnectCachePromise;
}
