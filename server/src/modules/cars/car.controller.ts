import type { Request, Response } from 'express';
import { bodyOf, paramOf, queryOf } from '../../common/http';
import { created, done, ok, paged } from '../../common/response';
import type { CreateCarBody, ListCarsQuery, UpdateCarBody } from './car.schema';
import { getCarStats } from './car.stats';
import * as service from './car.service';

export async function list(req: Request, res: Response) {
  const { items, meta } = await service.list(queryOf<ListCarsQuery>(req));
  paged(res, items, meta, 'Cars fetched successfully');
}

export async function stats(_req: Request, res: Response) {
  ok(res, await getCarStats(), 'Car statistics fetched successfully');
}

export async function get(req: Request, res: Response) {
  ok(res, await service.getById(paramOf(req)), 'Car fetched successfully');
}

export async function create(req: Request, res: Response) {
  created(res, await service.create(bodyOf<CreateCarBody>(req)), 'Car created successfully');
}

export async function update(req: Request, res: Response) {
  ok(
    res,
    await service.update(paramOf(req), bodyOf<UpdateCarBody>(req)),
    'Car updated successfully',
  );
}

export async function remove(req: Request, res: Response) {
  await service.remove(paramOf(req));
  done(res, 'Car deleted successfully');
}
