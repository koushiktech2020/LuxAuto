import { Access, ModuleKey } from '@app/core/auth/auth.models';
import { BadgeTone } from '@app/shared/ui/badge/badge';
import { TableColumn } from '@app/shared/ui/data-table/data-table';

export type { Access, ModuleKey };

/** One row of the permission matrix: the area's key and the name shown for it. */
export interface ModuleDef {
  key: ModuleKey;
  label: string;
}

/** A role as the API returns it, with how many team members hold it. */
export interface Role {
  id: string;
  name: string;
  description: string;
  tone: BadgeTone;
  /** Built-in roles (Super Admin) cannot be changed or deleted. */
  locked: boolean;
  access: Record<ModuleKey, Access>;
  members: number;
  createdAt: string;
  updatedAt: string;
}

/** What the form collects, and what is sent to create a role. */
export interface RoleDraft {
  name: string;
  description: string;
  tone: BadgeTone;
  access: Record<ModuleKey, Access>;
}

export const ACCESS_LABEL: Record<Access, string> = {
  full: 'Full',
  view: 'View',
  none: 'None',
};

export const ACCESS_TONE: Record<Access, BadgeTone> = {
  full: 'success',
  view: 'info',
  none: 'neutral',
};

/** What a click on a matrix cell changes the access to: None, then View, then Full, then None. */
export const NEXT_ACCESS: Record<Access, Access> = { none: 'view', view: 'full', full: 'none' };

export const ROLE_COLUMNS: readonly TableColumn<Role>[] = [
  { key: 'name', label: 'Role', type: 'status' },
  { key: 'description', label: 'Description', type: 'muted' },
  { key: 'members', label: 'Members', type: 'number' },
  { key: 'createdAt', label: 'Created', type: 'date' },
];

export const ROLE_SEARCH_KEYS: readonly (keyof Role & string)[] = ['name', 'description'];
