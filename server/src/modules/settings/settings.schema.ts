import { z } from 'zod';
import { text } from '../../common/validation';
import { emailSchema } from '../auth/auth.schema';
import { CURRENCIES } from './setting.model';

/**
 * The runtime knows every IANA zone and its aliases (Asia/Kolkata as well as Asia/Calcutta),
 * which `Intl.supportedValuesOf` does not list, so ask it to build a formatter instead.
 */
function isTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** Each section may be partial; the whole body must change something. */
export const updateSettingsBody = z
  .strictObject({
    profile: z
      .strictObject({
        fullName: text(80),
        email: emailSchema,
        phone: z.string().trim().max(30),
      })
      .partial(),
    business: z
      .strictObject({
        businessName: text(80),
        currency: z.enum(CURRENCIES),
        timezone: z.string().refine(isTimeZone, 'Unknown time zone'),
      })
      .partial(),
    notifications: z
      .strictObject({
        orders: z.boolean(),
        payments: z.boolean(),
        signups: z.boolean(),
        inventory: z.boolean(),
        weeklySummary: z.boolean(),
      })
      .partial(),
    security: z.strictObject({ twoFactorEnabled: z.boolean() }).partial(),
  })
  .partial()
  .refine(
    (body) => Object.values(body).some((section) => section && Object.keys(section).length > 0),
    'Provide at least one setting to update',
  );

export type UpdateSettingsBody = z.infer<typeof updateSettingsBody>;
