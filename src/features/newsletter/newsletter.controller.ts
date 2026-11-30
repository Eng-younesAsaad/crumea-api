import type { Request, Response } from 'express';
import { sendSuccess } from '../../lib/api-response.js';
import type { ValidatedLocals } from '../../middlewares/validate.middleware.js';
import type { newsletterSubscribeSchema } from './newsletter.schema.js';
import { newsletterService } from './newsletter.service.js';

export async function subscribeNewsletter(
  _req: Request,
  res: Response<unknown, ValidatedLocals<'body', typeof newsletterSubscribeSchema>>,
): Promise<void> {
  const result = await newsletterService.subscribe(res.locals.body.email);
  const statusCode = result.alreadySubscribed ? 200 : 201;
  sendSuccess(res, result, { statusCode });
}
