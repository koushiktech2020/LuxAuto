import type { HydratedDocument } from 'mongoose';
import { Role, type IRole } from '../modules/roles/role.model';
import {
  uniformAccess,
  type AccessMap,
  type BadgeTone,
  type ModuleKey,
} from '../modules/roles/permissions';

export const SUPER_ADMIN = 'Super Admin';

type Levels = [
  dashboard: AccessMap['dashboard'],
  cars: AccessMap['cars'],
  orders: AccessMap['orders'],
  users: AccessMap['users'],
  transactions: AccessMap['transactions'],
  content: AccessMap['content'],
  crm: AccessMap['crm'],
  reports: AccessMap['reports'],
  support: AccessMap['support'],
  settings: AccessMap['settings'],
];

const ORDER: ModuleKey[] = [
  'dashboard',
  'cars',
  'orders',
  'users',
  'transactions',
  'content',
  'crm',
  'reports',
  'support',
  'settings',
];

const access = (levels: Levels): AccessMap =>
  Object.fromEntries(ORDER.map((key, index) => [key, levels[index]])) as AccessMap;

interface RoleDefinition {
  name: string;
  description: string;
  tone: BadgeTone;
  locked: boolean;
  access: AccessMap;
}

/** The permission matrix from the design, plus a row for the Support module. */
export const ROLE_DEFINITIONS: RoleDefinition[] = [
  {
    name: SUPER_ADMIN,
    description: 'Full access to every module and setting.',
    tone: 'accent',
    locked: true,
    access: uniformAccess('full'),
  },
  {
    name: 'Manager',
    description: 'Oversees inventory, orders and reporting.',
    tone: 'info',
    locked: false,
    access: access([
      'full',
      'full',
      'full',
      'full',
      'full',
      'view',
      'full',
      'full',
      'view',
      'none',
    ]),
  },
  {
    name: 'Sales Executive',
    description: 'Handles leads, orders and customer follow-ups.',
    tone: 'success',
    locked: false,
    access: access([
      'view',
      'full',
      'full',
      'view',
      'view',
      'none',
      'full',
      'view',
      'view',
      'none',
    ]),
  },
  {
    name: 'Support Agent',
    description: 'Answers tickets and views customer records.',
    tone: 'warning',
    locked: false,
    access: access([
      'view',
      'none',
      'view',
      'view',
      'none',
      'none',
      'view',
      'none',
      'full',
      'none',
    ]),
  },
  {
    name: 'Content Editor',
    description: 'Creates and publishes website content.',
    tone: 'neutral',
    locked: false,
    access: access([
      'view',
      'none',
      'none',
      'none',
      'none',
      'full',
      'none',
      'none',
      'none',
      'none',
    ]),
  },
];

/**
 * Makes sure the built-in roles exist. Super Admin is re-asserted on every run (it must always
 * be able to do everything); the others are only created, never overwritten, so changes made
 * in the Roles screen survive a re-seed.
 */
export async function seedRoles(): Promise<Map<string, HydratedDocument<IRole>>> {
  const roles = new Map<string, HydratedDocument<IRole>>();

  for (const definition of ROLE_DEFINITIONS) {
    const update = definition.locked ? { $set: definition } : { $setOnInsert: definition };
    const role = await Role.findOneAndUpdate({ name: definition.name }, update, {
      upsert: true,
      returnDocument: 'after',
      collation: { locale: 'en', strength: 2 },
    });
    if (role) {
      roles.set(role.name, role);
    }
  }
  return roles;
}
