import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { isProduction } from '../config/env.config.js';
import { ApiError, type ErrorDetail } from '../lib/api-error.js';
import { sendError } from '../lib/api-response.js';

/** Shape of errors raised by Express' built-in body parsers (`body-parser` / `raw-body`). */
interface HttpParserError {
  type: string;
  status: number;
}

function isHttpParserError(err: unknown): err is HttpParserError {
  return (
    typeof err === 'object' &&
    err !== null &&
    'type' in err &&
    typeof err.type === 'string' &&
    'status' in err &&
    typeof err.status === 'number'
  );
}

export function zodIssuesToDetails(error: ZodError): ErrorDetail[] {
  return error.issues.map((issue) => ({
    field: issue.path.map(String).join('.') || '(root)',
    message: issue.message,
  }));
}

export const errorMiddleware: ErrorRequestHandler = (err: unknown, _req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }

  if (err instanceof ApiError) {
    if (err.statusCode >= 500) {
      console.error(err);
    }
    sendError(res, {
      statusCode: err.statusCode,
      code: err.code,
      message: err.message,
      details: err.details,
    });
    return;
  }

  if (err instanceof ZodError) {
    sendError(res, {
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Request validation failed',
      details: zodIssuesToDetails(err),
    });
    return;
  }

  if (err instanceof SyntaxError && isHttpParserError(err) && err.type === 'entity.parse.failed') {
    sendError(res, {
      statusCode: 400,
      code: 'BAD_REQUEST',
      message: 'Malformed JSON in request body',
    });
    return;
  }

  if (isHttpParserError(err) && err.type === 'entity.too.large') {
    sendError(res, {
      statusCode: 413,
      code: 'PAYLOAD_TOO_LARGE',
      message: 'Request body exceeds the allowed size',
    });
    return;
  }

  console.error(err);
  sendError(res, {
    statusCode: 500,
    code: 'INTERNAL_ERROR',
    message: isProduction || !(err instanceof Error) ? 'Internal server error' : err.message,
  });
};
