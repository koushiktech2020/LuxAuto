/** Currencies the server accepts for the dealership. */
export const CURRENCIES = ['USD', 'EUR', 'GBP', 'INR', 'AED'] as const;

/** Zones offered in the list; the server accepts any IANA zone, and one saved elsewhere is added to it. */
export const TIMEZONES = [
  'America/New_York',
  'Europe/London',
  'Asia/Kolkata',
  'Asia/Dubai',
  'Asia/Dhaka',
] as const;

export interface ProfileSettings {
  fullName: string;
  email: string;
  phone: string;
}

export interface BusinessSettings {
  businessName: string;
  currency: string;
  timezone: string;
}

export interface NotificationSettings {
  orders: boolean;
  payments: boolean;
  signups: boolean;
  inventory: boolean;
  weeklySummary: boolean;
}

export interface SecuritySettings {
  twoFactorEnabled: boolean;
}

/** Everything the page shows, as `GET /settings` returns it. */
export interface AppSettings {
  profile: ProfileSettings;
  business: BusinessSettings;
  notifications: NotificationSettings;
  security: SecuritySettings;
}

/** What `PATCH /settings` takes: only the sections, and in them only the fields, that changed. */
export type SettingsChanges = { [S in keyof AppSettings]?: Partial<AppSettings[S]> };

export interface NotificationOption {
  control: keyof NotificationSettings;
  label: string;
  hint: string;
}

export const NOTIFICATION_OPTIONS: readonly NotificationOption[] = [
  { control: 'orders', label: 'New orders', hint: 'When a customer books a car.' },
  { control: 'payments', label: 'Payments', hint: 'Deposits, refunds and failed payments.' },
  { control: 'signups', label: 'New sign-ups', hint: 'When a new user registers.' },
  { control: 'inventory', label: 'Low inventory', hint: 'When a brand is running out of stock.' },
  { control: 'weeklySummary', label: 'Weekly summary email', hint: 'Sales and growth every Monday.' },
];

/** The fields of `now` that differ from `saved`, grouped by section; empty when nothing changed. */
export function settingsChanges(saved: AppSettings, now: AppSettings): SettingsChanges {
  const changes: Record<string, Record<string, unknown>> = {};
  for (const section of Object.keys(saved) as (keyof AppSettings)[]) {
    const before = saved[section] as unknown as Record<string, unknown>;
    const after = now[section] as unknown as Record<string, unknown>;
    for (const field of Object.keys(before)) {
      const same =
        field === 'email'
          ? String(after[field]).toLowerCase() === String(before[field]).toLowerCase()
          : after[field] === before[field];
      if (!same) {
        (changes[section] ??= {})[field] = after[field];
      }
    }
  }
  return changes as SettingsChanges;
}
