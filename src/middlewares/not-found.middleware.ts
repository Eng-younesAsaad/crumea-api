import type { RequestHandler } from 'express';
import { ApiError } from '../lib/api-error.js';

export const notFoundMiddleware: RequestHandler = (req, _res, next) => {
  next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
};
