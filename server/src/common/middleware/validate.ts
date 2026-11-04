import type { NextFunction, Request, Response } from 'express';
import type { ZodType } from 'zod';
import { validationError } from '../errors';

interface Schemas {
  params?: ZodType;
  query?: ZodType;
  body?: ZodType;
}

/**
 * Validates and replaces `req.params`, `req.query` and `req.body` with the parsed values, so
 * handlers only ever see data that passed the schema (unknown keys stripped or rejected,
 * strings coerced). All problems are reported together as a 422.
 */
export const validate =
  (schemas: Schemas) =>
  (req: Request, _res: Response, next: NextFunction): void => {
    const details: { path: string; message: string }[] = [];

    for (const part of ['params', 'query', 'body'] as const) {
      const schema = schemas[part];
      if (!schema) {
        continue;
      }
      // A request without a body leaves `req.body` undefined.
      const result = schema.safeParse(req[part] ?? {});
      if (!result.success) {
        for (const issue of result.error.issues) {
          details.push({ path: [part, ...issue.path].join('.'), message: issue.message });
        }
        continue;
      }
      if (part === 'query') {
        // Express 5 exposes `req.query` as a read-only getter, so it has to be redefined.
        Object.defineProperty(req, 'query', {
          value: result.data,
          configurable: true,
          enumerable: true,
        });
      } else {
        req[part] = result.data as never;
      }
    }

    next(details.length > 0 ? validationError('Request validation failed', details) : undefined);
  };
