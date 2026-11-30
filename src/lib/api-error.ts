export interface ErrorDetail {
  field: string;
  message: string;
}

export type ErrorCode =
  | 'BAD_REQUEST'
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'PAYLOAD_TOO_LARGE'
  | 'TOO_MANY_REQUESTS'
  | 'INTERNAL_ERROR'
  | 'SERVICE_UNAVAILABLE';

interface ApiErrorOptions {
  details?: readonly ErrorDetail[];
  cause?: unknown;
}

export class ApiError extends Error {
  public readonly statusCode: number;
  public readonly code: ErrorCode;
  public readonly details: readonly ErrorDetail[] | undefined;

  public constructor(
    statusCode: number,
    code: ErrorCode,
    message: string,
    options: ApiErrorOptions = {},
  ) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = options.details;
  }

  public static badRequest(
    message = 'Bad request',
    details?: readonly ErrorDetail[],
    code: ErrorCode = 'BAD_REQUEST',
  ): ApiError {
    return new ApiError(400, code, message, details === undefined ? {} : { details });
  }

  public static unauthorized(message = 'Authentication required'): ApiError {
    return new ApiError(401, 'UNAUTHORIZED', message);
  }

  public static forbidden(message = 'You do not have permission to perform this action'): ApiError {
    return new ApiError(403, 'FORBIDDEN', message);
  }

  public static notFound(message = 'Resource not found'): ApiError {
    return new ApiError(404, 'NOT_FOUND', message);
  }

  public static conflict(message = 'Resource conflict'): ApiError {
    return new ApiError(409, 'CONFLICT', message);
  }

  public static tooManyRequests(message = 'Too many requests, please try again later'): ApiError {
    return new ApiError(429, 'TOO_MANY_REQUESTS', message);
  }

  public static internal(message = 'Internal server error', cause?: unknown): ApiError {
    return new ApiError(500, 'INTERNAL_ERROR', message, cause === undefined ? {} : { cause });
  }

  public static serviceUnavailable(message = 'Service unavailable', cause?: unknown): ApiError {
    return new ApiError(503, 'SERVICE_UNAVAILABLE', message, cause === undefined ? {} : { cause });
  }
}
