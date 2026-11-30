import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { Router, type Express } from 'express';
import helmet from 'helmet';
import { env } from './config/env.config.js';
import { authRouter } from './features/auth/auth.routes.js';
import { categoriesRouter } from './features/categories/categories.routes.js';
import { healthRouter } from './features/health/health.routes.js';
import { newsletterRouter } from './features/newsletter/newsletter.routes.js';
import { ordersRouter } from './features/orders/orders.routes.js';
import { productsRouter } from './features/products/products.routes.js';
import { errorMiddleware } from './middlewares/error.middleware.js';
import { notFoundMiddleware } from './middlewares/not-found.middleware.js';
import { apiRateLimiter } from './middlewares/rate-limit.middleware.js';

function createApiRouter(): Router {
  const router = Router();
  router.use('/health', healthRouter);
  router.use('/auth', authRouter);
  router.use('/categories', categoriesRouter);
  router.use('/products', productsRouter);
  router.use('/orders', ordersRouter);
  router.use('/newsletter', newsletterRouter);
  return router;
}

export function createApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  app.use('/api', apiRateLimiter, createApiRouter());

  app.use(notFoundMiddleware);
  app.use(errorMiddleware);

  return app;
}
