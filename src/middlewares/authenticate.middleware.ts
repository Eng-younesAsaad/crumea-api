import type { RequestHandler } from 'express';
import { verifyAccessToken } from '../features/auth/auth.tokens.js';
import type { AuthContext } from '../features/auth/auth.types.js';
import { ApiError } from '../lib/api-error.js';

declare module 'express-serve-static-core' {
  interface Locals {
    auth?: AuthContext;
  }
}

const BEARER_PREFIX = 'Bearer ';

function extractBearerToken(authorizationHeader: string | undefined): string {
  if (authorizationHeader === undefined || !authorizationHeader.startsWith(BEARER_PREFIX)) {
    throw ApiError.unauthorized('Missing or invalid Authorization header');
  }

  const token = authorizationHeader.slice(BEARER_PREFIX.length).trim();
  if (token.length === 0) {
    throw ApiError.unauthorized('Missing Bearer token');
  }

  return token;
}

export const requireAuth: RequestHandler = async (req, res, next) => {
  const token = extractBearerToken(req.headers.authorization);
  res.locals.auth = await verifyAccessToken(token);
  next();
};

export const optionalAuth: RequestHandler = async (req, res, next) => {
  const authorizationHeader = req.headers.authorization;
  if (authorizationHeader === undefined || authorizationHeader.trim().length === 0) {
    next();
    return;
  }

  const token = extractBearerToken(authorizationHeader);
  res.locals.auth = await verifyAccessToken(token);
  next();
};
