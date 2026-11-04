import type { Request, Response } from 'express';
import { bodyOf, paramOf, queryOf } from '../../common/http';
import { created, done, ok, paged } from '../../common/response';
import type { CreateOrderBody, ListOrdersQuery, UpdateOrderBody } from './order.schema';
import { getOrderInsights, getOrderStats } from './order.stats';
import * as service from './order.service';

export async function list(req: Request, res: Response) {
  const { items, meta } = await service.list(queryOf<ListOrdersQuery>(req));
  paged(res, items, meta, 'Orders fetched successfully');
}

export async function stats(_req: Request, res: Response) {
  ok(res, await getOrderStats(), 'Order statistics fetched successfully');
}

export async function insights(_req: Request, res: Response) {
  ok(res, await getOrderInsights(), 'Order insights fetched successfully');
}

export async function get(req: Request, res: Response) {
  ok(res, await service.getById(paramOf(req)), 'Order fetched successfully');
}

export async function create(req: Request, res: Response) {
  created(res, await service.create(bodyOf<CreateOrderBody>(req)), 'Order created successfully');
}

export async function update(req: Request, res: Response) {
  ok(
    res,
    await service.update(paramOf(req), bodyOf<UpdateOrderBody>(req)),
    'Order updated successfully',
  );
}

export async function remove(req: Request, res: Response) {
  await service.remove(paramOf(req));
  done(res, 'Order deleted successfully');
}
