import type { RequestHandler } from 'express';
import type { AuthContext } from '../features/auth/auth.types.js';
import type { Role } from '../generated/prisma/client.js';
import { ApiError } from '../lib/api-error.js';

export function requireRole(...allowedRoles: readonly Role[]): RequestHandler {
  return (_req, res, next) => {
    const auth = res.locals.auth;
    if (auth === undefined) {
      next(ApiError.unauthorized('Authentication required'));
      return;
    }

    if (!allowedRoles.includes(auth.role)) {
      next(ApiError.forbidden('You do not have permission to perform this action'));
      return;
    }

    next();
  };
}

export function assertResourceOwner(auth: AuthContext, ownerUserId: string | null): void {
  if (auth.role === 'ADMIN') {
    return;
  }

  if (ownerUserId !== null && auth.userId === ownerUserId) {
    return;
  }

  throw ApiError.forbidden('You do not have permission to access this resource');
}
