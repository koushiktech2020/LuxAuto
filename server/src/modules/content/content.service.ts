import { notFound } from '../../common/errors';
import { paginate, searchFilter } from '../../common/pagination';
import { ContentItem } from './content.model';
import type { CreateContentBody, ListContentQuery, UpdateContentBody } from './content.schema';

export function list(query: ListContentQuery) {
  const { q, status, type } = query;
  return paginate(
    ContentItem,
    {
      ...searchFilter(q, ['title', 'author', 'type']),
      ...(status && { status }),
      ...(type && { type }),
    },
    query,
  );
}

export async function getById(id: string) {
  const item = await ContentItem.findById(id);
  if (!item) {
    throw notFound('Content item');
  }
  return item;
}

export const create = (input: CreateContentBody) => ContentItem.create(input);

export async function update(id: string, patch: UpdateContentBody) {
  const item = await ContentItem.findByIdAndUpdate(id, patch, {
    returnDocument: 'after',
    runValidators: true,
  });
  if (!item) {
    throw notFound('Content item');
  }
  return item;
}

export async function remove(id: string): Promise<void> {
  const item = await ContentItem.findByIdAndDelete(id);
  if (!item) {
    throw notFound('Content item');
  }
}
