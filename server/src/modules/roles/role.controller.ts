import type { Request, Response } from 'express';
import { bodyOf, paramOf } from '../../common/http';
import { created, done, ok } from '../../common/response';
import type { CreateRoleBody, UpdateRoleBody } from './role.schema';
import * as service from './role.service';

export async function list(_req: Request, res: Response) {
  const { roles, modules } = await service.list();
  // `meta.modules` lists the matrix rows (key + label) in display order.
  ok(res, roles, 'Roles fetched successfully', { meta: { modules } });
}

export async function stats(_req: Request, res: Response) {
  ok(res, await service.getRoleStats(), 'Role statistics fetched successfully');
}

export async function get(req: Request, res: Response) {
  ok(res, await service.getById(paramOf(req)), 'Role fetched successfully');
}

export async function create(req: Request, res: Response) {
  created(res, await service.create(bodyOf<CreateRoleBody>(req)), 'Role created successfully');
}

export async function update(req: Request, res: Response) {
  const role = await service.update(paramOf(req), bodyOf<UpdateRoleBody>(req));
  ok(res, role, 'Role updated successfully');
}

export async function remove(req: Request, res: Response) {
  await service.remove(paramOf(req));
  done(res, 'Role deleted successfully');
}
