import type { Request, RequestHandler, Response } from 'express';
import { sendSuccess } from '../../lib/api-response.js';
import type { ValidatedLocals } from '../../middlewares/validate.middleware.js';
import type {
  categoryIdParamSchema,
  createCategorySchema,
  updateCategorySchema,
} from './categories.schema.js';
import { categoriesService } from './categories.service.js';

export const listCategories: RequestHandler = async (_req, res) => {
  const categories = await categoriesService.listCategories();
  sendSuccess(res, categories);
};

export async function createCategory(
  _req: Request,
  res: Response<unknown, ValidatedLocals<'body', typeof createCategorySchema>>,
): Promise<void> {
  const category = await categoriesService.createCategory(res.locals.body);
  sendSuccess(res, category, { statusCode: 201 });
}

export async function updateCategory(
  _req: Request,
  res: Response<
    unknown,
    ValidatedLocals<'params', typeof categoryIdParamSchema> &
      ValidatedLocals<'body', typeof updateCategorySchema>
  >,
): Promise<void> {
  const category = await categoriesService.updateCategory(res.locals.params.id, res.locals.body);
  sendSuccess(res, category);
}

export async function deleteCategory(
  _req: Request,
  res: Response<unknown, ValidatedLocals<'params', typeof categoryIdParamSchema>>,
): Promise<void> {
  const deleted = await categoriesService.deleteCategory(res.locals.params.id);
  sendSuccess(res, deleted);
}
