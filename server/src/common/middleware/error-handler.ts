import type { ErrorRequestHandler, RequestHandler } from 'express';
import mongoose from 'mongoose';
import { AppError, notFound } from '../errors';
import { fail } from '../response';
import { env } from '../../config/env';

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(notFound(`Route ${req.method} ${req.path}`));
};

interface Mapped {
  status: number;
  code: string;
  message: string;
  details?: unknown;
}

/** Turns anything thrown below into a stable `{ error: { code, message, details? } }` body. */
function mapError(error: unknown): Mapped | null {
  if (error instanceof AppError) {
    return {
      status: error.status,
      code: error.code,
      message: error.message,
      details: error.details,
    };
  }
  if (error instanceof mongoose.Error.CastError) {
    return { status: 400, code: 'BAD_REQUEST', message: `Invalid value for "${error.path}"` };
  }
  if (error instanceof mongoose.Error.ValidationError) {
    const details = Object.values(error.errors).map((e) => ({ path: e.path, message: e.message }));
    return { status: 422, code: 'VALIDATION_ERROR', message: 'Validation failed', details };
  }
  if (typeof error === 'object' && error !== null) {
    const candidate = error as { code?: unknown; keyValue?: unknown; type?: unknown };
    // Unique index violation.
    if (candidate.code === 11000) {
      const fields = Object.keys((candidate.keyValue as object | undefined) ?? {});
      return {
        status: 409,
        code: 'CONFLICT',
        message: fields.length > 0 ? `${fields.join(', ')} already exists` : 'Duplicate value',
        details: fields.map((path) => ({ path, message: 'Must be unique' })),
      };
    }
    // body-parser: malformed JSON or an oversized payload.
    if (candidate.type === 'entity.parse.failed') {
      return { status: 400, code: 'BAD_REQUEST', message: 'Request body is not valid JSON' };
    }
    if (candidate.type === 'entity.too.large') {
      return { status: 413, code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large' };
    }
  }
  return null;
}

export const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  const mapped = mapError(error);
  if (mapped) {
    fail(res, mapped.status, mapped.code, mapped.message, mapped.details ?? null);
    return;
  }

  req.log.error({ err: error }, 'Unhandled error');
  // Internals stay in the logs; only development builds echo them back.
  const message = env.isProduction
    ? 'Something went wrong'
    : String((error as Error)?.message ?? error);
  fail(res, 500, 'INTERNAL_ERROR', message);
};
