import { HttpErrorResponse } from '@angular/common/http';

/**
 * The one shape every API response has, success or failure (see the server's common/response.ts):
 * the same six keys, always present.
 */
export interface ApiResponse<T = unknown> {
  success: boolean;
  /** The HTTP status, repeated in the body. */
  statusCode: number;
  message: string;
  /** The result, or null when there is none (deletes, errors). */
  data: T | null;
  /** Paging (`page`, `limit`, `total`, `totalPages`), counts, plus `requestId` and `timestamp`. */
  meta: ApiMeta;
  /** Null on success; on failure a stable `code` and, for validation, a list of field problems. */
  error: ApiError | null;
}

export interface ApiMeta {
  requestId: string | null;
  timestamp: string;
  [key: string]: unknown;
}

export interface ApiError {
  code: string;
  details: unknown;
}

/** One problem with one field, as the server reports validation errors. */
export interface FieldProblem {
  path: string;
  message: string;
}

/** The API's own explanation of a failed request, when the body is one of ours. */
function bodyOf(error: unknown): Partial<ApiResponse> | null {
  if (error instanceof HttpErrorResponse && typeof error.error === 'object' && error.error) {
    return error.error as Partial<ApiResponse>;
  }
  return null;
}

/** The stable error code (`VALIDATION_ERROR`, `CONFLICT`...) for branching, or null if there is none. */
export function apiErrorCode(error: unknown): string | null {
  return bodyOf(error)?.error?.code ?? null;
}

/** The message the server gave for a failure, or `fallback` when the body is not one of ours. */
export function apiErrorMessage(error: unknown, fallback = 'Something went wrong.'): string {
  const message = bodyOf(error)?.message;
  return typeof message === 'string' && message.length > 0 ? message : fallback;
}

/** Field-level problems of a validation error (empty for every other kind of failure). */
export function apiFieldProblems(error: unknown): FieldProblem[] {
  const details = bodyOf(error)?.error?.details;
  return Array.isArray(details) ? (details as FieldProblem[]) : [];
}

/** A short, readable summary of a failure for a toast: the message plus the first field problem. */
export function apiErrorSummary(error: unknown, fallback = 'Something went wrong.'): string {
  const message = apiErrorMessage(error, fallback);
  const [first] = apiFieldProblems(error);
  if (!first) {
    return message;
  }
  const field = first.path.split('.').at(-1) ?? first.path;
  return `${message} (${field}: ${first.message})`;
}

/** Paging numbers the server puts in `meta` for list endpoints. */
export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

/** One page of a list, as the app uses it. */
export interface Paged<T> {
  items: T[];
  meta: PageMeta;
}

/** Reads the paging numbers out of `meta`, tolerating a response that has none. */
export function pageMetaOf(meta: ApiMeta | undefined, itemCount: number): PageMeta {
  const num = (value: unknown, fallback: number) => (typeof value === 'number' ? value : fallback);
  return {
    page: num(meta?.['page'], 1),
    limit: num(meta?.['limit'], itemCount),
    total: num(meta?.['total'], itemCount),
    totalPages: num(meta?.['totalPages'], 1),
  };
}
