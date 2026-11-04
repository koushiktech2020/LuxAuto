import type { Request, Response } from 'express';
import { bodyOf, paramOf, queryOf } from '../../common/http';
import { created, done, ok, paged } from '../../common/response';
import type { CreateUserBody, ListUsersQuery, UpdateUserBody } from './user.schema';
import { getUserStats } from './user.stats';
import * as service from './user.service';

export async function list(req: Request, res: Response) {
  const { items, meta } = await service.list(queryOf<ListUsersQuery>(req));
  paged(res, items, meta, 'Users fetched successfully');
}

export async function stats(_req: Request, res: Response) {
  ok(res, await getUserStats(), 'User statistics fetched successfully');
}

export async function get(req: Request, res: Response) {
  ok(res, await service.getById(paramOf(req)), 'User fetched successfully');
}

export async function create(req: Request, res: Response) {
  created(res, await service.create(bodyOf<CreateUserBody>(req)), 'User created successfully');
}

export async function update(req: Request, res: Response) {
  ok(
    res,
    await service.update(paramOf(req), bodyOf<UpdateUserBody>(req)),
    'User updated successfully',
  );
}

export async function remove(req: Request, res: Response) {
  await service.remove(paramOf(req));
  done(res, 'User deleted successfully');
}
