import { model } from 'mongoose';
import { createSchema } from '../../db/schema';

export const CURRENCIES = ['USD', 'EUR', 'GBP', 'INR', 'AED'] as const;
export type Currency = (typeof CURRENCIES)[number];

/**
 * Business-wide settings. There is one document, found by its `key`, rather than one row per
 * setting, so reading everything is a single query.
 */
export interface IBusinessSetting {
  key: 'business';
  businessName: string;
  currency: Currency;
  timezone: string;
}

const settingSchema = createSchema<IBusinessSetting>({
  key: { type: String, enum: ['business'], required: true },
  businessName: { type: String, required: true, trim: true, maxlength: 80 },
  currency: { type: String, enum: CURRENCIES, default: 'USD' },
  timezone: { type: String, default: 'America/New_York' },
});

settingSchema.index({ key: 1 }, { unique: true });

export const BusinessSetting = model<IBusinessSetting>('Setting', settingSchema);

export const DEFAULT_BUSINESS = {
  businessName: 'LuxAuto Motors',
  currency: 'USD',
  timezone: 'America/New_York',
} as const;
