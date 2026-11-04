import type { HydratedDocument } from 'mongoose';
import { conflict, notFound, validationError } from '../../common/errors';
import { paginate, searchFilter } from '../../common/pagination';
import { RefreshToken } from '../auth/refresh-token.model';
import { hashPassword } from '../auth/password.service';
import { Role, type IRole } from '../roles/role.model';
import { Admin, type IAdmin } from './admin.model';
import type {
  CreateAdminBody,
  ListAdminsQuery,
  ResetPasswordBody,
  UpdateAdminBody,
} from './admin.schema';

type Populated = Omit<HydratedDocument<IAdmin>, 'role'> & { role: HydratedDocument<IRole> };

const withRole = [{ path: 'role', select: 'name tone locked' }];

/** A team member as the roles/team screens show them: the role is a name, not a document. */
function toMember(admin: Populated) {
  return {
    ...admin.toJSON(),
    role: { id: admin.role.id, name: admin.role.name, tone: admin.role.tone },
  };
}

export async function list(query: ListAdminsQuery) {
  const { q, status, roleId } = query;
  const { items, meta } = await paginate(
    Admin,
    {
      ...searchFilter(q, ['fullName', 'email']),
      ...(status && { status }),
      ...(roleId && { role: roleId }),
    },
    query,
    withRole,
  );
  return { items: (items as unknown as Populated[]).map(toMember), meta };
}

async function requireAdmin(id: string): Promise<Populated> {
  const admin = await Admin.findById(id).populate(withRole);
  if (!admin?.role) {
    throw notFound('Team member');
  }
  return admin as unknown as Populated;
}

export async function getById(id: string) {
  return toMember(await requireAdmin(id));
}

async function requireRole(roleId: string) {
  const role = await Role.findById(roleId);
  if (!role) {
    throw validationError('Request validation failed', [
      { path: 'body.roleId', message: 'Role not found' },
    ]);
  }
  return role;
}

/** The panel must always have someone who can manage it; never remove the last Super Admin. */
async function assertNotLastSuperAdmin(admin: Populated): Promise<void> {
  if (!admin.role.locked || admin.status !== 'active') {
    return;
  }
  const lockedRoles = await Role.find({ locked: true }).distinct('_id');
  const others = await Admin.countDocuments({
    _id: { $ne: admin._id },
    status: 'active',
    role: { $in: lockedRoles },
  });
  if (others === 0) {
    throw conflict('At least one active Super Admin is required');
  }
}

export async function create(input: CreateAdminBody) {
  const { password, roleId, ...fields } = input;
  const role = await requireRole(roleId);
  const admin = await Admin.create({
    ...fields,
    role: role._id,
    passwordHash: await hashPassword(password),
  });
  return getById(admin.id);
}

export async function update(id: string, patch: UpdateAdminBody, actingAdminId: string) {
  const admin = await requireAdmin(id);
  const { roleId, ...fields } = patch;

  const losesSuperAdmin =
    patch.status === 'disabled' || (roleId !== undefined && roleId !== admin.role.id);
  if (losesSuperAdmin) {
    if (patch.status === 'disabled' && admin.id === actingAdminId) {
      throw conflict('You cannot disable your own account');
    }
    await assertNotLastSuperAdmin(admin);
  }

  admin.set(fields);
  if (roleId) {
    admin.role = await requireRole(roleId);
  }
  await admin.save();

  if (patch.status === 'disabled') {
    // A disabled account is signed out everywhere straight away.
    await RefreshToken.deleteMany({ admin: admin._id });
  }
  return getById(id);
}

export async function resetPassword(id: string, { newPassword }: ResetPasswordBody) {
  const admin = await Admin.findById(id).select('+passwordHash');
  if (!admin) {
    throw notFound('Team member');
  }
  admin.passwordHash = await hashPassword(newPassword);
  await admin.save();
  await RefreshToken.deleteMany({ admin: admin._id });
}

export async function remove(id: string, actingAdminId: string): Promise<void> {
  const admin = await requireAdmin(id);
  if (admin.id === actingAdminId) {
    throw conflict('You cannot delete your own account');
  }
  await assertNotLastSuperAdmin(admin);
  await admin.deleteOne();
  await RefreshToken.deleteMany({ admin: admin._id });
}
