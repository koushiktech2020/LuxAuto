import { Schema, Types, model } from 'mongoose';
import { createSchema, type Timestamps } from '../../db/schema';

/** Which admin preference (settings page) switches a kind of notification on or off. */
export const NOTIFICATION_KINDS = ['order', 'payment', 'signup', 'inventory', 'ticket'] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export interface INotification extends Timestamps {
  kind: NotificationKind;
  icon: string;
  title: string;
  text: string;
  /** Admins who have read it; the notification itself is shared by the whole team. */
  readBy: Types.ObjectId[];
}

const notificationSchema = createSchema<INotification>({
  kind: { type: String, enum: NOTIFICATION_KINDS, required: true },
  icon: { type: String, required: true },
  title: { type: String, required: true, maxlength: 120 },
  text: { type: String, required: true, maxlength: 300 },
  readBy: { type: [{ type: Schema.Types.ObjectId, ref: 'Admin' }], default: [] },
});

notificationSchema.index({ createdAt: -1 });
// Old notifications clean themselves up after 90 days.
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 86_400 });

export const Notification = model<INotification>('Notification', notificationSchema);
