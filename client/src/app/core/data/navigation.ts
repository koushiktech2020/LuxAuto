import { NavItem } from '@app/core/models/dashboard.models';

export const MAIN_NAV: readonly NavItem[] = [
  { label: 'Dashboard', path: 'dashboard', icon: 'dashboard', module: 'dashboard' },
  { label: 'Car Management', path: 'car-management', icon: 'car', module: 'cars' },
  { label: 'Orders & Sales', path: 'orders-sales', icon: 'orders', module: 'orders' },
  { label: 'User Management', path: 'user-management', icon: 'users', module: 'users' },
  { label: 'Transactions', path: 'transactions', icon: 'transactions', module: 'transactions' },
  { label: 'Content', path: 'content', icon: 'content', module: 'content' },
  { label: 'CRM', path: 'crm', icon: 'crm', module: 'crm' },
];

export const SETTINGS_NAV: readonly NavItem[] = [
  // Settings is the signed-in person's own profile, so it has no module guard.
  { label: 'Settings', path: 'settings', icon: 'settings' },
  { label: 'Reports', path: 'reports', icon: 'reports', module: 'reports' },
  { label: 'Support', path: 'support', icon: 'support', module: 'support' },
  // Roles and the team are managed under "Settings & Roles" in the permission matrix.
  { label: 'Roles', path: 'roles', icon: 'roles', module: 'settings' },
];

export const ALL_NAV: readonly NavItem[] = [...MAIN_NAV, ...SETTINGS_NAV];
