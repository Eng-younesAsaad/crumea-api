import { Router } from 'express';
import { requireAuth } from '../../middlewares/authenticate.middleware.js';
import { requireRole } from '../../middlewares/authorize.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import {
  createProduct,
  deleteProduct,
  getProductById,
  listProducts,
  updateProduct,
} from './products.controller.js';
import {
  createProductSchema,
  productIdParamSchema,
  productQuerySchema,
  updateProductSchema,
} from './products.schema.js';

export const productsRouter: Router = Router();

productsRouter.get('/', validate('query', productQuerySchema), listProducts);
productsRouter.get('/:id', validate('params', productIdParamSchema), getProductById);

productsRouter.post(
  '/',
  requireAuth,
  requireRole('ADMIN'),
  validate('body', createProductSchema),
  createProduct,
);

productsRouter.patch(
  '/:id',
  requireAuth,
  requireRole('ADMIN'),
  validate('params', productIdParamSchema),
  validate('body', updateProductSchema),
  updateProduct,
);

productsRouter.delete(
  '/:id',
  requireAuth,
  requireRole('ADMIN'),
  validate('params', productIdParamSchema),
  deleteProduct,
);
