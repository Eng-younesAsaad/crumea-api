import rateLimit from 'express-rate-limit';
import { env } from '../config/env.config.js';
import { sendError } from '../lib/api-response.js';

const FIFTEEN_MINUTES_MS = 15 * 60 * 1_000;
const RATE_LIMIT_MESSAGE = 'Too many requests, please try again later';

export const apiRateLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES_MS,
  limit: 100,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: (req) =>
    env.NODE_ENV === 'test' || req.path === '/health' || req.originalUrl.startsWith('/api/health'),
  handler: (_req, res) => {
    sendError(res, {
      statusCode: 429,
      code: 'TOO_MANY_REQUESTS',
      message: RATE_LIMIT_MESSAGE,
    });
  },
});

export const authRateLimiter = rateLimit({
  windowMs: FIFTEEN_MINUTES_MS,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => env.NODE_ENV === 'test',
  handler: (_req, res) => {
    sendError(res, {
      statusCode: 429,
      code: 'TOO_MANY_REQUESTS',
      message: RATE_LIMIT_MESSAGE,
    });
  },
});
