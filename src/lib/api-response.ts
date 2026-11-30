import type { Response } from 'express';
import type { ErrorDetail } from './api-error.js';

export type ResponseMeta = Readonly<Record<string, unknown>>;

export interface SuccessResponse<T, M = ResponseMeta> {
  success: true;
  data: T;
  meta?: M;
}

export interface ErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: ErrorDetail[];
  };
}

export type ApiResponse<T, M = ResponseMeta> = SuccessResponse<T, M> | ErrorResponse;

export interface SendSuccessOptions<M = ResponseMeta> {
  statusCode?: number;
  meta?: M;
}

export function sendSuccess<T, M = ResponseMeta>(
  res: Response,
  data: T,
  options?: SendSuccessOptions<M>,
): void;
export function sendSuccess<T, M = ResponseMeta>(
  res: Response,
  data: T,
  statusCode?: number,
  meta?: M,
): void;
export function sendSuccess<T, M = ResponseMeta>(
  res: Response,
  data: T,
  optionsOrStatusCode?: SendSuccessOptions<M> | number,
  maybeMeta?: M,
): void {
  let statusCode = 200;
  let meta: M | undefined;

  if (typeof optionsOrStatusCode === 'number') {
    statusCode = optionsOrStatusCode;
    meta = maybeMeta;
  } else if (optionsOrStatusCode !== undefined) {
    statusCode = optionsOrStatusCode.statusCode ?? 200;
    meta = optionsOrStatusCode.meta;
  }

  const body: SuccessResponse<T, M> =
    meta === undefined ? { success: true, data } : { success: true, data, meta };

  res.status(statusCode).json(body);
}

interface SendErrorOptions {
  statusCode: number;
  code: string;
  message: string;
  details?: readonly ErrorDetail[] | undefined;
}

export function sendError(res: Response, options: SendErrorOptions): void {
  const { statusCode, code, message, details } = options;
  const body: ErrorResponse =
    details === undefined || details.length === 0
      ? { success: false, error: { code, message } }
      : { success: false, error: { code, message, details: [...details] } };

  res.status(statusCode).json(body);
}
