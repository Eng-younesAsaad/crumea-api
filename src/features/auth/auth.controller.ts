import type { Request, RequestHandler, Response } from 'express';
import { ApiError } from '../../lib/api-error.js';
import { sendSuccess } from '../../lib/api-response.js';
import type { ValidatedLocals } from '../../middlewares/validate.middleware.js';
import { extractRefreshTokenCookie, type loginSchema, type registerSchema } from './auth.schema.js';
import { authService } from './auth.service.js';
import { clearRefreshCookie, setRefreshCookie } from './auth.tokens.js';
import type { AuthResponsePayload } from './auth.types.js';

export async function register(
  _req: Request,
  res: Response<unknown, ValidatedLocals<'body', typeof registerSchema>>,
): Promise<void> {
  const result = await authService.register(res.locals.body);
  setRefreshCookie(res, result.refreshToken);

  const payload: AuthResponsePayload = {
    user: result.user,
    accessToken: result.accessToken,
  };
  sendSuccess(res, payload, { statusCode: 201 });
}

export async function login(
  _req: Request,
  res: Response<unknown, ValidatedLocals<'body', typeof loginSchema>>,
): Promise<void> {
  const result = await authService.login(res.locals.body);
  setRefreshCookie(res, result.refreshToken);

  const payload: AuthResponsePayload = {
    user: result.user,
    accessToken: result.accessToken,
  };
  sendSuccess(res, payload);
}

export const refresh: RequestHandler = async (req, res) => {
  const rawToken = extractRefreshTokenCookie(req.cookies);

  try {
    const result = await authService.refresh(rawToken);
    setRefreshCookie(res, result.refreshToken);

    const payload: AuthResponsePayload = {
      user: result.user,
      accessToken: result.accessToken,
    };
    sendSuccess(res, payload);
  } catch (error: unknown) {
    clearRefreshCookie(res);
    throw error;
  }
};

export const logout: RequestHandler = async (req, res) => {
  const rawToken = extractRefreshTokenCookie(req.cookies);
  await authService.logout(rawToken);
  clearRefreshCookie(res);
  sendSuccess(res, { loggedOut: true });
};

export const getMe: RequestHandler = async (_req, res) => {
  const auth = res.locals.auth;
  if (auth === undefined) {
    throw ApiError.unauthorized('Authentication required');
  }

  const user = await authService.getMe(auth.userId);
  sendSuccess(res, { user });
};
