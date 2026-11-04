import type { Response } from 'express';

/**
 * Every response from the API, success or failure, has exactly these keys in this order:
 *
 *   success     true for 2xx, false otherwise
 *   statusCode  the HTTP status, repeated in the body for clients that only keep the JSON
 *   message     a short human-readable sentence
 *   data        the result, or null when there is none (deletes, errors)
 *   meta        extra information about the response: paging, counts, the request id, the time
 *   error       null on success; on failure `{ code, details }` with a stable machine-readable code
 */
export interface ApiResponse<T = unknown> {
  success: boolean;
  statusCode: number;
  message: string;
  data: T | null;
  meta: ResponseMeta;
  error: ApiErrorBody | null;
}

export interface ApiErrorBody {
  /** Stable code to branch on, e.g. `VALIDATION_ERROR` or `NOT_FOUND`. */
  code: string;
  /** Field-level problems for validation errors, otherwise null. */
  details: unknown;
}

export interface ResponseMeta {
  /** Also sent as the `x-request-id` header; quote it when reporting a problem. */
  requestId: string | null;
  timestamp: string;
  /** Anything else the endpoint adds: `page`, `limit`, `total`, `totalPages`, `unread`... */
  [key: string]: unknown;
}

function build<T>(
  res: Response,
  parts: {
    statusCode: number;
    message: string;
    data: T | null;
    meta?: Record<string, unknown>;
    error: ApiErrorBody | null;
  },
): ApiResponse<T> {
  const requestId = res.getHeader('x-request-id');
  return {
    success: parts.statusCode >= 200 && parts.statusCode < 300,
    statusCode: parts.statusCode,
    message: parts.message,
    data: parts.data,
    meta: {
      ...parts.meta,
      requestId: requestId === undefined ? null : String(requestId),
      timestamp: new Date().toISOString(),
    },
    error: parts.error,
  };
}

interface SuccessOptions {
  statusCode?: number;
  meta?: Record<string, unknown>;
}

/** 200 with a result. */
export function ok<T>(
  res: Response,
  data: T,
  message = 'Request completed successfully',
  options: SuccessOptions = {},
): void {
  const statusCode = options.statusCode ?? 200;
  res
    .status(statusCode)
    .json(build(res, { statusCode, message, data, meta: options.meta, error: null }));
}

/** 201: something new was created. */
export const created = <T>(res: Response, data: T, message = 'Created successfully') =>
  ok(res, data, message, { statusCode: 201 });

/** 200 with `data: null`: the action happened and there is nothing to return (deletes, logout...). */
export const done = (res: Response, message = 'Done', meta?: Record<string, unknown>) =>
  ok(res, null, message, { meta });

/** A page of a list: the paging numbers go into `meta`. */
export const paged = <T>(
  res: Response,
  items: T[],
  pageMeta: Record<string, unknown>,
  message = 'Fetched successfully',
) => ok(res, items, message, { meta: pageMeta });

/** Failure, in the same shape as success: `data` is null and `error` says what went wrong. */
export function fail(
  res: Response,
  statusCode: number,
  code: string,
  message: string,
  details: unknown = null,
): void {
  res
    .status(statusCode)
    .json(build(res, { statusCode, message, data: null, error: { code, details } }));
}
