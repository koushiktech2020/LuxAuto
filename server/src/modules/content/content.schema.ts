import { z } from 'zod';
import { atLeastOne, listQuery, optionalEnum, text } from '../../common/validation';
import { CONTENT_STATUSES, CONTENT_TYPES } from './content.model';

const fields = {
  title: text(140),
  type: z.enum(CONTENT_TYPES),
  author: text(80),
  status: z.enum(CONTENT_STATUSES),
  views: z.number().int().min(0),
};

export const createContentBody = z.strictObject({
  ...fields,
  status: fields.status.default('Draft'),
  views: fields.views.default(0),
});

export const updateContentBody = atLeastOne(fields);

export const listContentQuery = listQuery({
  sortable: ['updatedAt', 'title', 'type', 'author', 'status', 'views'],
  defaultSort: 'updatedAt',
  filters: { status: optionalEnum(CONTENT_STATUSES), type: optionalEnum(CONTENT_TYPES) },
});

export type CreateContentBody = z.infer<typeof createContentBody>;
export type UpdateContentBody = z.infer<typeof updateContentBody>;
export type ListContentQuery = z.infer<typeof listContentQuery>;
