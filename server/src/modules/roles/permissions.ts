/** The areas of the admin panel a role can be given access to, in the order the matrix shows. */
export const MODULES = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'cars', label: 'Car Management' },
  { key: 'orders', label: 'Orders & Sales' },
  { key: 'users', label: 'User Management' },
  { key: 'transactions', label: 'Transactions' },
  { key: 'content', label: 'Content' },
  { key: 'crm', label: 'CRM' },
  { key: 'reports', label: 'Reports' },
  { key: 'support', label: 'Support' },
  { key: 'settings', label: 'Settings & Roles' },
] as const;

export type ModuleKey = (typeof MODULES)[number]['key'];
export const MODULE_KEYS = MODULES.map((module) => module.key) as [ModuleKey, ...ModuleKey[]];

export const ACCESS_LEVELS = ['none', 'view', 'full'] as const;
export type Access = (typeof ACCESS_LEVELS)[number];

export type AccessMap = Record<ModuleKey, Access>;

const RANK: Record<Access, number> = { none: 0, view: 1, full: 2 };

/** `view` lets a role read a module; `full` also lets it change things. */
export const allows = (access: Access, needed: Exclude<Access, 'none'>): boolean =>
  RANK[access] >= RANK[needed];

export const BADGE_TONES = ['neutral', 'accent', 'info', 'success', 'warning', 'danger'] as const;
export type BadgeTone = (typeof BADGE_TONES)[number];

/** A map giving every module the same level. */
export const uniformAccess = (level: Access): AccessMap =>
  Object.fromEntries(MODULE_KEYS.map((key) => [key, level])) as AccessMap;
