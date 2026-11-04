import type { HydratedDocument } from 'mongoose';
import { conflict, forbidden, notFound } from '../../common/errors';
import { measure, statCard, type StatCard } from '../../common/stats';
import { Admin } from '../admins/admin.model';
import { accessOf } from '../auth/auth.service';
import { MODULES, uniformAccess, type AccessMap } from './permissions';
import { Role, type IRole } from './role.model';
import type { CreateRoleBody, UpdateRoleBody } from './role.schema';

/** Roles as the matrix shows them: the role itself plus how many team members hold it. */
async function withMembers(roles: HydratedDocument<IRole>[]) {
  const counts = await Admin.aggregate<{ _id: unknown; count: number }>([
    { $group: { _id: '$role', count: { $sum: 1 } } },
  ]);
  const byRole = new Map(counts.map((entry) => [String(entry._id), entry.count]));
  return roles.map((role) => ({ ...role.toJSON(), members: byRole.get(role.id) ?? 0 }));
}

export async function list() {
  const roles = await Role.find().sort({ createdAt: 1, _id: 1 });
  return { roles: await withMembers(roles), modules: MODULES };
}

async function requireRole(id: string) {
  const role = await Role.findById(id);
  if (!role) {
    throw notFound('Role');
  }
  return role;
}

export async function getById(id: string) {
  const [role] = await withMembers([await requireRole(id)]);
  return role;
}

/** Fills in every module so a stored role always has an explicit level for each. */
const fullMap = (given: Partial<AccessMap>): AccessMap => ({ ...uniformAccess('none'), ...given });

export async function create(input: CreateRoleBody) {
  const role = await Role.create({ ...input, access: fullMap(input.access) });
  return { ...role.toJSON(), members: 0 };
}

export async function update(id: string, patch: UpdateRoleBody) {
  const role = await requireRole(id);
  if (role.locked) {
    throw forbidden(`${role.name} is built in and cannot be changed`);
  }

  const { access, ...fields } = patch;
  role.set(fields);
  if (access) {
    role.access = fullMap({ ...accessOf(role), ...access });
  }
  await role.save();
  return getById(id);
}

export async function remove(id: string): Promise<void> {
  const role = await requireRole(id);
  if (role.locked) {
    throw forbidden(`${role.name} is built in and cannot be deleted`);
  }
  const members = await Admin.countDocuments({ role: role._id });
  if (members > 0) {
    throw conflict(
      `${members} team ${members === 1 ? 'member holds' : 'members hold'} this role. Move them to another role first.`,
    );
  }
  await role.deleteOne();
}

export async function getRoleStats(): Promise<StatCard[]> {
  const roles = await Role.find();
  const fullAccessRoles = roles
    .filter((role) => Object.values(accessOf(role)).every((level) => level === 'full'))
    .map((role) => role._id);

  const [roleCount, members, admins, disabled] = await Promise.all([
    measure({ model: Role, dateField: 'createdAt' }),
    measure({ model: Admin, dateField: 'createdAt' }),
    measure({ model: Admin, dateField: 'createdAt', match: { role: { $in: fullAccessRoles } } }),
    measure({ model: Admin, dateField: 'createdAt', match: { status: 'disabled' } }),
  ]);

  return [
    statCard(
      { id: 'roles', title: 'Total Roles', format: 'number', icon: 'roles', highlighted: true },
      roleCount,
      'total',
    ),
    statCard(
      { id: 'members', title: 'Team Members', format: 'number', icon: 'users' },
      members,
      'total',
    ),
    statCard(
      { id: 'admins', title: 'Full-access Admins', format: 'number', icon: 'lock' },
      admins,
      'total',
    ),
    statCard(
      { id: 'disabled', title: 'Disabled Accounts', format: 'number', icon: 'alert' },
      disabled,
      'total',
    ),
  ];
}
