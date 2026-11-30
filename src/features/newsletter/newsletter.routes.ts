import { Router } from 'express';
import { validate } from '../../middlewares/validate.middleware.js';
import { subscribeNewsletter } from './newsletter.controller.js';
import { newsletterSubscribeSchema } from './newsletter.schema.js';

export const newsletterRouter: Router = Router();

newsletterRouter.post(
  '/subscribe',
  validate('body', newsletterSubscribeSchema),
  subscribeNewsletter,
);
