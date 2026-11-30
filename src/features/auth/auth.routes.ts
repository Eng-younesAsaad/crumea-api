import { Router } from 'express';
import { requireAuth } from '../../middlewares/authenticate.middleware.js';
import { authRateLimiter } from '../../middlewares/rate-limit.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { getMe, login, logout, refresh, register } from './auth.controller.js';
import { loginSchema, registerSchema } from './auth.schema.js';

export const authRouter: Router = Router();

authRouter.post('/register', authRateLimiter, validate('body', registerSchema), register);
authRouter.post('/login', authRateLimiter, validate('body', loginSchema), login);
authRouter.post('/refresh', refresh);
authRouter.post('/logout', logout);
authRouter.get('/me', requireAuth, getMe);
