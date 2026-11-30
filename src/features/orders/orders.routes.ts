import { Router } from 'express';
import { optionalAuth, requireAuth } from '../../middlewares/authenticate.middleware.js';
import { requireRole } from '../../middlewares/authorize.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import {
  createOrder,
  getOrderById,
  listAllOrders,
  listMyOrders,
  updateOrderStatus,
} from './orders.controller.js';
import {
  createOrderSchema,
  orderIdParamSchema,
  orderListQuerySchema,
  updateOrderStatusSchema,
} from './orders.schema.js';

export const ordersRouter: Router = Router();

ordersRouter.post('/', optionalAuth, validate('body', createOrderSchema), createOrder);

// IMPORTANT: Define `/me` BEFORE `/:id` so `/me` is never captured by the `:id` parameter.
ordersRouter.get('/me', requireAuth, validate('query', orderListQuerySchema), listMyOrders);

ordersRouter.get(
  '/',
  requireAuth,
  requireRole('ADMIN'),
  validate('query', orderListQuerySchema),
  listAllOrders,
);

ordersRouter.get('/:id', requireAuth, validate('params', orderIdParamSchema), getOrderById);

ordersRouter.patch(
  '/:id/status',
  requireAuth,
  requireRole('ADMIN'),
  validate('params', orderIdParamSchema),
  validate('body', updateOrderStatusSchema),
  updateOrderStatus,
);
