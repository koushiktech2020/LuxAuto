import type { Request, RequestHandler } from 'express';
import { forbidden, unauthorized } from '../../common/errors';
import { Admin } from '../admins/admin.model';
import type { IRole } from '../roles/role.model';
import { allows, type Access, type ModuleKey } from '../roles/permissions';
import { accessOf } from './auth.service';
import type { AuthContext } from './auth.types';
import { verifyAccessToken } from './token.service';
import type { HydratedDocument } from 'mongoose';

/**
 * Requires a valid `Authorization: Bearer <jwt>` header and loads the admin's current role,
 * so a role change or a disabled account takes effect on the very next request.
 */
export const authenticate: RequestHandler = async (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    throw unauthorized();
  }

  const adminId = verifyAccessToken(header.slice('Bearer '.length));
  const admin = await Admin.findById(adminId).populate<{ role: HydratedDocument<IRole> | null }>(
    'role',
  );
  if (!admin?.role || admin.status !== 'active') {
    throw unauthorized('Invalid or expired access token', 'INVALID_TOKEN');
  }

  req.auth = {
    adminId: admin.id,
    roleId: admin.role.id,
    roleName: admin.role.name,
    access: accessOf(admin.role),
  };
  next();
};

/** Guards a route by module: `view` for reading, `full` for anything that changes data. */
export const requireAccess =
  (module: ModuleKey, needed: Exclude<Access, 'none'> = 'view'): RequestHandler =>
  (req, _res, next) => {
    next(allows(req.auth?.access[module] ?? 'none', needed) ? undefined : forbidden());
  };

/** The caller's identity; only valid on routes behind `authenticate`. */
export function authOf(req: Request): AuthContext {
  if (!req.auth) {
    throw unauthorized();
  }
  return req.auth;
}
