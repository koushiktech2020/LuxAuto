import { model } from 'mongoose';
import { createSchema, type Timestamps } from '../../db/schema';

export const USER_ROLES = ['Buyer', 'Seller', 'Dealer'] as const;
export const USER_STATUSES = ['Active', 'Inactive', 'Suspended', 'Pending'] as const;
export type UserRole = (typeof USER_ROLES)[number];
export type UserStatus = (typeof USER_STATUSES)[number];

/** A customer of the business (buyer, seller or dealer). Team members live in the admins module. */
export interface IUser extends Timestamps {
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  lastActiveAt: Date;
}

const userSchema = createSchema<IUser>({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
  role: { type: String, enum: USER_ROLES, default: 'Buyer' },
  status: { type: String, enum: USER_STATUSES, default: 'Active' },
  lastActiveAt: { type: Date, default: Date.now },
});

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ status: 1, createdAt: -1 });

export const User = model<IUser>('User', userSchema);
