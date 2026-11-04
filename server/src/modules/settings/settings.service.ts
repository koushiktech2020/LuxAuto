import { forbidden, notFound } from '../../common/errors';
import { Admin } from '../admins/admin.model';
import { allows } from '../roles/permissions';
import type { AuthContext } from '../auth/auth.types';
import { BusinessSetting, DEFAULT_BUSINESS } from './setting.model';
import type { UpdateSettingsBody } from './settings.schema';

/** The one business document, created with defaults the first time anything asks for it. */
const loadBusiness = () =>
  BusinessSetting.findOneAndUpdate(
    { key: 'business' },
    { $setOnInsert: { key: 'business', ...DEFAULT_BUSINESS } },
    { upsert: true, returnDocument: 'after' },
  );

/** Everything the settings page shows, in one object: the caller's profile plus the business. */
export async function get(adminId: string) {
  const [admin, business] = await Promise.all([Admin.findById(adminId), loadBusiness()]);
  if (!admin || !business) {
    throw notFound('Account');
  }

  return {
    profile: { fullName: admin.fullName, email: admin.email, phone: admin.phone ?? '' },
    business: {
      businessName: business.businessName,
      currency: business.currency,
      timezone: business.timezone,
    },
    notifications: {
      orders: admin.notifications.orders,
      payments: admin.notifications.payments,
      signups: admin.notifications.signups,
      inventory: admin.notifications.inventory,
      weeklySummary: admin.notifications.weeklySummary,
    },
    security: { twoFactorEnabled: admin.twoFactorEnabled },
  };
}

/**
 * Saves the sections that were sent. Profile, notification and security settings belong to
 * the caller; business settings affect everyone, so they need full access to Settings.
 */
export async function update(auth: AuthContext, body: UpdateSettingsBody) {
  const { profile, business, notifications, security } = body;

  if (business && Object.keys(business).length > 0 && !allows(auth.access.settings, 'full')) {
    throw forbidden('Only users with full Settings access can change business settings');
  }

  const admin = await Admin.findById(auth.adminId);
  if (!admin) {
    throw notFound('Account');
  }

  if (profile) {
    admin.set(profile);
  }
  for (const [name, enabled] of Object.entries(notifications ?? {})) {
    admin.set(`notifications.${name}`, enabled);
  }
  if (security?.twoFactorEnabled !== undefined) {
    admin.twoFactorEnabled = security.twoFactorEnabled;
  }
  await admin.save();

  if (business && Object.keys(business).length > 0) {
    await BusinessSetting.updateOne({ key: 'business' }, { $set: business }, { upsert: true });
  }
  return get(auth.adminId);
}
