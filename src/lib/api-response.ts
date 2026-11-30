import type { Response } from 'express';
import type { ErrorDetail } from './api-error.js';

export type ResponseMeta = Readonly<Record<string, unknown>>;

export interface SuccessResponse<T> {
  success: true;
  data: T;
  meta?: ResponseMeta;
}

export interface ErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: ErrorDetail[];
  };
}

export type ApiResponse<T> = SuccessResponse<T> | ErrorResponse;

interface SendSuccessOptions {
  statusCode?: number;
  meta?: ResponseMeta;
}

export function sendSuccess<T>(res: Response, data: T, options: SendSuccessOptions = {}): void {
  const { statusCode = 200, meta } = options;
  const body: SuccessResponse<T> =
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
