import { z } from 'zod';

const OBJECT_ID = /^[a-f\d]{24}$/i;

/** A MongoDB id as it travels over the API: a 24-character hex string. */
export const objectId = z.string().regex(OBJECT_ID, 'Must be a valid id');

export const idParams = z.object({ id: objectId });

/** Trimmed, non-empty text with an upper bound, so nothing unbounded reaches the database. */
export const text = (max: number) => z.string().trim().min(1).max(max);

/** Query values arrive as strings; empty ones ("?status=") are treated as not given. */
const emptyToUndefined = (value: unknown) => (value === '' ? undefined : value);

export const optionalText = (max = 100) =>
  z.preprocess(emptyToUndefined, z.string().trim().max(max).optional());

export const optionalEnum = <const T extends readonly [string, ...string[]]>(values: T) =>
  z.preprocess(emptyToUndefined, z.enum(values).optional());

/**
 * Builds the query-string schema every list endpoint shares: paging, free-text `q`,
 * a whitelisted sort column, plus whatever filters the module adds.
 */
export function listQuery<
  const S extends readonly [string, ...string[]],
  F extends z.ZodRawShape = Record<never, never>,
>(options: { sortable: S; defaultSort: S[number]; filters?: F }) {
  return z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    q: optionalText(100),
    sort: z.enum(options.sortable).default(options.defaultSort),
    order: z.enum(['asc', 'desc']).default('desc'),
    ...(options.filters ?? ({} as F)),
  });
}

export interface PageQuery {
  page: number;
  limit: number;
  sort: string;
  order: 'asc' | 'desc';
}

/** Rejects `{}` on PATCH bodies: an update that changes nothing is almost certainly a bug. */
export const atLeastOne = <T extends z.ZodRawShape>(shape: T) =>
  z
    .object(shape)
    .partial()
    .strict()
    .refine((value) => Object.values(value).some((entry) => entry !== undefined), {
      message: 'Provide at least one field to update',
    });
