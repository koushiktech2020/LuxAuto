import type { Model, PopulateOptions, QueryFilter } from 'mongoose';
import type { PageQuery } from './validation';

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface Page<T> {
  items: T[];
  meta: PageMeta;
}

/** English, case-insensitive ordering so "bentley" does not sort after "Rolls-Royce". */
const COLLATION = { locale: 'en', strength: 2 } as const;

export async function paginate<T>(
  model: Model<T>,
  filter: QueryFilter<T>,
  query: PageQuery,
  populate: PopulateOptions[] = [],
) {
  const { page, limit, sort, order } = query;
  const direction = order === 'asc' ? 1 : -1;

  const [items, total] = await Promise.all([
    model
      .find(filter)
      .collation(COLLATION)
      // `_id` as a tiebreaker keeps paging stable when many rows share the sort value.
      .sort({ [sort]: direction, _id: direction })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate(populate),
    model.countDocuments(filter),
  ]);

  return {
    items,
    meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
}

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** `{ $or: [...] }` matching `term` (case-insensitive, literal) in any of `fields`. */
export function searchFilter(term: string | undefined, fields: readonly string[]) {
  if (!term) {
    return {};
  }
  const pattern = new RegExp(escapeRegex(term), 'i');
  return { $or: fields.map((field) => ({ [field]: pattern })) };
}
