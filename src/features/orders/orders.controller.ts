import type { Request, Response } from 'express';
import { ApiError } from '../../lib/api-error.js';
import { sendSuccess } from '../../lib/api-response.js';
import type { ValidatedLocals } from '../../middlewares/validate.middleware.js';
import type {
  createOrderSchema,
  orderIdParamSchema,
  orderListQuerySchema,
  updateOrderStatusSchema,
} from './orders.schema.js';
import { ordersService } from './orders.service.js';

export async function createOrder(
  _req: Request,
  res: Response<unknown, ValidatedLocals<'body', typeof createOrderSchema>>,
): Promise<void> {
  const userId = res.locals.auth?.userId ?? null;
  const order = await ordersService.createOrder(res.locals.body, userId);
  sendSuccess(res, order, { statusCode: 201 });
}

export async function listMyOrders(
  _req: Request,
  res: Response<unknown, ValidatedLocals<'query', typeof orderListQuerySchema>>,
): Promise<void> {
  const auth = res.locals.auth;
  if (auth === undefined) {
    throw ApiError.unauthorized('Authentication required');
  }

  const { items, meta } = await ordersService.listMyOrders(auth.userId, res.locals.query);
  sendSuccess(res, items, 200, meta);
}

export async function listAllOrders(
  _req: Request,
  res: Response<unknown, ValidatedLocals<'query', typeof orderListQuerySchema>>,
): Promise<void> {
  const { items, meta } = await ordersService.listAllOrders(res.locals.query);
  sendSuccess(res, items, 200, meta);
}

export async function getOrderById(
  _req: Request,
  res: Response<unknown, ValidatedLocals<'params', typeof orderIdParamSchema>>,
): Promise<void> {
  const auth = res.locals.auth;
  if (auth === undefined) {
    throw ApiError.unauthorized('Authentication required');
  }

  const order = await ordersService.getOrderById(res.locals.params.id, auth);
  sendSuccess(res, order);
}

export async function updateOrderStatus(
  _req: Request,
  res: Response<
    unknown,
    ValidatedLocals<'params', typeof orderIdParamSchema> &
      ValidatedLocals<'body', typeof updateOrderStatusSchema>
  >,
): Promise<void> {
  const order = await ordersService.updateOrderStatus(res.locals.params.id, res.locals.body.status);
  sendSuccess(res, order);
}
