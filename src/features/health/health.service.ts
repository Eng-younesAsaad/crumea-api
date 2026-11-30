import { ApiError } from '../../lib/api-error.js';
import { prisma } from '../../lib/prisma.js';
import type { HealthStatus } from './health.types.js';

const DB_CHECK_TIMEOUT_MS = 5_000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`Database check timed out after ${ms}ms`));
    }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => {
    clearTimeout(timer);
  });
}

export const healthService = {
  async getStatus(): Promise<HealthStatus> {
    try {
      await withTimeout(prisma.$queryRaw`SELECT 1`, DB_CHECK_TIMEOUT_MS);
    } catch (error: unknown) {
      throw ApiError.serviceUnavailable('Database is unavailable', error);
    }

    return {
      status: 'ok',
      database: 'connected',
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    };
  },
};
