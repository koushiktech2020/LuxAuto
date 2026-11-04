import type { Request, Response } from 'express';
import { bodyOf, paramOf, queryOf } from '../../common/http';
import { created, done, ok, paged } from '../../common/response';
import { authOf } from '../auth/auth.middleware';
import type {
  CreateAdminBody,
  ListAdminsQuery,
  ResetPasswordBody,
  UpdateAdminBody,
} from './admin.schema';
import * as service from './admin.service';

export async function list(req: Request, res: Response) {
  const { items, meta } = await service.list(queryOf<ListAdminsQuery>(req));
  paged(res, items, meta, 'Team members fetched successfully');
}

export async function get(req: Request, res: Response) {
  ok(res, await service.getById(paramOf(req)), 'Team member fetched successfully');
}

export async function create(req: Request, res: Response) {
  const member = await service.create(bodyOf<CreateAdminBody>(req));
  created(res, member, 'Team member created successfully');
}

export async function update(req: Request, res: Response) {
  const member = await service.update(
    paramOf(req),
    bodyOf<UpdateAdminBody>(req),
    authOf(req).adminId,
  );
  ok(res, member, 'Team member updated successfully');
}

export async function resetPassword(req: Request, res: Response) {
  await service.resetPassword(paramOf(req), bodyOf<ResetPasswordBody>(req));
  done(res, 'Password reset successfully. The member has been signed out everywhere.');
}

export async function remove(req: Request, res: Response) {
  await service.remove(paramOf(req), authOf(req).adminId);
  done(res, 'Team member deleted successfully');
}
