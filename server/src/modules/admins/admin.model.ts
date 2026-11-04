import { Types, model } from 'mongoose';
import { createSchema } from '../../db/schema';

export const ADMIN_STATUSES = ['active', 'disabled'] as const;
export type AdminStatus = (typeof ADMIN_STATUSES)[number];

export interface INotificationPrefs {
  orders: boolean;
  payments: boolean;
  signups: boolean;
  inventory: boolean;
  weeklySummary: boolean;
}

/** A team member who can sign in to the admin panel (not a customer; see the users module). */
export interface IAdmin {
  fullName: string;
  email: string;
  passwordHash: string;
  phone?: string;
  role: Types.ObjectId;
  status: AdminStatus;
  twoFactorEnabled: boolean;
  notifications: INotificationPrefs;
  lastLoginAt?: Date;
}

const adminSchema = createSchema<IAdmin>(
  {
    fullName: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    passwordHash: { type: String, required: true, select: false },
    phone: { type: String, trim: true, maxlength: 30 },
    role: { type: Types.ObjectId, ref: 'Role', required: true, index: true },
    status: { type: String, enum: ADMIN_STATUSES, default: 'active' },
    twoFactorEnabled: { type: Boolean, default: false },
    notifications: {
      type: {
        orders: { type: Boolean, default: true },
        payments: { type: Boolean, default: true },
        signups: { type: Boolean, default: false },
        inventory: { type: Boolean, default: true },
        weeklySummary: { type: Boolean, default: true },
      },
      default: () => ({}),
      _id: false,
    },
    lastLoginAt: Date,
  },
  { hidden: ['passwordHash'] },
);

adminSchema.index({ email: 1 }, { unique: true });

export const Admin = model<IAdmin>('Admin', adminSchema);
