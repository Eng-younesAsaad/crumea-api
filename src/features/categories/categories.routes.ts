import { Router } from 'express';
import { requireAuth } from '../../middlewares/authenticate.middleware.js';
import { requireRole } from '../../middlewares/authorize.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import {
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory,
} from './categories.controller.js';
import {
  categoryIdParamSchema,
  createCategorySchema,
  updateCategorySchema,
} from './categories.schema.js';

export const categoriesRouter: Router = Router();

categoriesRouter.get('/', listCategories);

categoriesRouter.post(
  '/',
  requireAuth,
  requireRole('ADMIN'),
  validate('body', createCategorySchema),
  createCategory,
);

categoriesRouter.patch(
  '/:id',
  requireAuth,
  requireRole('ADMIN'),
  validate('params', categoryIdParamSchema),
  validate('body', updateCategorySchema),
  updateCategory,
);

categoriesRouter.delete(
  '/:id',
  requireAuth,
  requireRole('ADMIN'),
  validate('params', categoryIdParamSchema),
  deleteCategory,
);
