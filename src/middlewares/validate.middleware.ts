import type { NextFunction, Request, Response } from 'express';
import type { z } from 'zod';
import { ApiError } from '../lib/api-error.js';
import { zodIssuesToDetails } from './error.middleware.js';

export type ValidationSource = 'body' | 'query' | 'params';

/**
 * Typed shape of `res.locals` after `validate(source, schema)` has run: the parsed output is
 * stored at `res.locals[source]` (`res.locals.body`, `res.locals.query`, `res.locals.params`).
 * The raw `req.*` objects are never mutated (in Express 5 `req.query` is a read-only getter).
 *
 * Downstream handlers opt into the typed shape via Express' `LocalsObj` generic, e.g.
 * `(req: Request, res: Response<unknown, ValidatedLocals<'body', typeof schema>>) => ...`.
 * Multiple validators compose with intersections:
 * `ValidatedLocals<'params', typeof paramsSchema> & ValidatedLocals<'body', typeof bodySchema>`.
 */
export type ValidatedLocals<S extends ValidationSource, T extends z.ZodType> = {
  [K in S]: z.output<T>;
};

export function validate<S extends ValidationSource, T extends z.ZodType>(source: S, schema: T) {
  return (
    req: Request,
    res: Response<unknown, ValidatedLocals<S, T>>,
    next: NextFunction,
  ): void => {
    const result = schema.safeParse(req[source]);

    if (!result.success) {
      next(
        ApiError.badRequest(
          'Request validation failed',
          zodIssuesToDetails(result.error),
          'VALIDATION_ERROR',
        ),
      );
      return;
    }

    // Same object reference, widened to the mapped type so `[source]` resolves to `z.output<T>`.
    const locals: ValidatedLocals<S, T> = res.locals;
    locals[source] = result.data;
    next();
  };
}
