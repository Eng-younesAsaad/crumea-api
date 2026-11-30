import type { Request, Response } from 'express';
import { sendSuccess } from '../../lib/api-response.js';
import type { ValidatedLocals } from '../../middlewares/validate.middleware.js';
import type {
  createProductSchema,
  productIdParamSchema,
  productQuerySchema,
  updateProductSchema,
} from './products.schema.js';
import { productsService } from './products.service.js';

export async function listProducts(
  _req: Request,
  res: Response<unknown, ValidatedLocals<'query', typeof productQuerySchema>>,
): Promise<void> {
  const { items, meta } = await productsService.listProducts(res.locals.query);
  sendSuccess(res, items, 200, meta);
}

export async function getProductById(
  _req: Request,
  res: Response<unknown, ValidatedLocals<'params', typeof productIdParamSchema>>,
): Promise<void> {
  const product = await productsService.getProductById(res.locals.params.id);
  sendSuccess(res, product);
}

export async function createProduct(
  _req: Request,
  res: Response<unknown, ValidatedLocals<'body', typeof createProductSchema>>,
): Promise<void> {
  const product = await productsService.createProduct(res.locals.body);
  sendSuccess(res, product, { statusCode: 201 });
}

export async function updateProduct(
  _req: Request,
  res: Response<
    unknown,
    ValidatedLocals<'params', typeof productIdParamSchema> &
      ValidatedLocals<'body', typeof updateProductSchema>
  >,
): Promise<void> {
  const product = await productsService.updateProduct(res.locals.params.id, res.locals.body);
  sendSuccess(res, product);
}

export async function deleteProduct(
  _req: Request,
  res: Response<unknown, ValidatedLocals<'params', typeof productIdParamSchema>>,
): Promise<void> {
  const deleted = await productsService.deleteProduct(res.locals.params.id);
  sendSuccess(res, deleted);
}
