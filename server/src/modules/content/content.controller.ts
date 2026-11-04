import type { Request, Response } from 'express';
import { bodyOf, paramOf, queryOf } from '../../common/http';
import { created, done, ok, paged } from '../../common/response';
import type { CreateContentBody, ListContentQuery, UpdateContentBody } from './content.schema';
import { getContentByType, getContentStats } from './content.stats';
import * as service from './content.service';

export async function list(req: Request, res: Response) {
  const { items, meta } = await service.list(queryOf<ListContentQuery>(req));
  paged(res, items, meta, 'Content items fetched successfully');
}

export async function stats(_req: Request, res: Response) {
  ok(res, await getContentStats(), 'Content item statistics fetched successfully');
}

export async function insights(_req: Request, res: Response) {
  ok(res, { byType: await getContentByType() }, 'Content insights fetched successfully');
}

export async function get(req: Request, res: Response) {
  ok(res, await service.getById(paramOf(req)), 'Content item fetched successfully');
}

export async function create(req: Request, res: Response) {
  created(
    res,
    await service.create(bodyOf<CreateContentBody>(req)),
    'Content item created successfully',
  );
}

export async function update(req: Request, res: Response) {
  ok(
    res,
    await service.update(paramOf(req), bodyOf<UpdateContentBody>(req)),
    'Content item updated successfully',
  );
}

export async function remove(req: Request, res: Response) {
  await service.remove(paramOf(req));
  done(res, 'Content item deleted successfully');
}
