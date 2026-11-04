import { BadgeTone } from '@app/shared/ui/badge/badge';
import { TableColumn } from '@app/shared/ui/data-table/data-table';

export const USER_ROLES = ['Buyer', 'Seller', 'Dealer'] as const;
export const USER_STATUSES = ['Active', 'Pending', 'Inactive', 'Suspended'] as const;
export type UserRole = (typeof USER_ROLES)[number];
export type UserStatus = (typeof USER_STATUSES)[number];

/** A customer as the API returns it. The join date is `createdAt`. Dates are ISO strings. */
export interface AppUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  lastActiveAt: string;
  createdAt: string;
  updatedAt: string;
}

/** What the form collects, and what is sent to create or change a user. */
export type UserDraft = Pick<AppUser, 'name' | 'email' | 'role' | 'status'>;

export const USER_COLUMNS: readonly TableColumn<AppUser>[] = [
  { key: 'name', label: 'User', type: 'user', subKey: 'email' },
  { key: 'role', label: 'Role' },
  { key: 'status', label: 'Status', type: 'status' },
  { key: 'createdAt', label: 'Joined', type: 'date' },
  { key: 'lastActiveAt', label: 'Last active', type: 'relative' },
];

export const USER_TONES: Record<string, BadgeTone> = {
  Active: 'success',
  Inactive: 'neutral',
  Pending: 'warning',
  Suspended: 'danger',
};
