import { Schema, model } from 'mongoose';
import { createSchema } from '../../db/schema';
import {
  ACCESS_LEVELS,
  BADGE_TONES,
  MODULE_KEYS,
  type AccessMap,
  type BadgeTone,
} from './permissions';

export interface IRole {
  name: string;
  description: string;
  tone: BadgeTone;
  /** Built-in roles (Super Admin) cannot be edited or deleted. */
  locked: boolean;
  access: AccessMap;
}

const accessSchema = new Schema(
  Object.fromEntries(
    MODULE_KEYS.map((key) => [key, { type: String, enum: ACCESS_LEVELS, default: 'none' }]),
  ),
  { _id: false },
);

const roleSchema = createSchema<IRole>({
  name: { type: String, required: true, trim: true, maxlength: 60 },
  description: { type: String, trim: true, maxlength: 200, default: '' },
  tone: { type: String, enum: BADGE_TONES, default: 'info' },
  locked: { type: Boolean, default: false },
  access: { type: accessSchema, default: () => ({}) },
});

// Names are unique regardless of case: "manager" and "Manager" are the same role.
roleSchema.index({ name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });

export const Role = model<IRole>('Role', roleSchema);
