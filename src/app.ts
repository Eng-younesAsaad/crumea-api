import cors from 'cors';
import express, { Router, type Express } from 'express';
import helmet from 'helmet';
import { env } from './config/env.config.js';
import { healthRouter } from './features/health/health.routes.js';
import { errorMiddleware } from './middlewares/error.middleware.js';
import { notFoundMiddleware } from './middlewares/not-found.middleware.js';

function createApiRouter(): Router {
  const router = Router();
  router.use('/health', healthRouter);
  return router;
}

export function createApp(): Express {
  const app = express();

  app.disable('x-powered-by');

  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }));
  app.use(express.json({ limit: '100kb' }));

  app.use('/api', createApiRouter());

  app.use(notFoundMiddleware);
  app.use(errorMiddleware);

  return app;
}
