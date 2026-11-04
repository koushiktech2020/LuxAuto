import { Types } from 'mongoose';
import { logger } from '../../config/logger';
import { notFound } from '../../common/errors';
import { Admin } from '../admins/admin.model';
import { Notification, type INotification, type NotificationKind } from './notification.model';

type NewNotification = Pick<INotification, 'kind' | 'icon' | 'title' | 'text'>;

/**
 * Tells the team about something that happened. Best effort by design: a failed
 * notification must never fail the order, payment or signup that caused it.
 */
export async function publish(notification: NewNotification): Promise<void> {
  try {
    await Notification.create(notification);
  } catch (error) {
    logger.warn({ err: error }, 'Could not publish notification');
  }
}

/** Kinds this admin switched off on the settings page; tickets always come through. */
async function mutedKinds(adminId: string) {
  const admin = await Admin.findById(adminId).select('notifications');
  const prefs = admin?.notifications;
  const muted: NotificationKind[] = [];
  if (prefs?.orders === false) muted.push('order');
  if (prefs?.payments === false) muted.push('payment');
  if (prefs?.signups === false) muted.push('signup');
  if (prefs?.inventory === false) muted.push('inventory');
  return muted;
}

export async function list(adminId: string, limit: number) {
  const reader = new Types.ObjectId(adminId);
  const filter = { kind: { $nin: await mutedKinds(adminId) } };
  const [items, unread] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).limit(limit),
    Notification.countDocuments({ ...filter, readBy: { $ne: reader } }),
  ]);

  return {
    items: items.map((item) => ({
      id: item.id,
      icon: item.icon,
      title: item.title,
      text: item.text,
      createdAt: item.createdAt,
      read: item.readBy.some((id) => id.equals(reader)),
    })),
    unread,
  };
}

export async function markRead(adminId: string, id: string): Promise<void> {
  const result = await Notification.updateOne(
    { _id: id },
    { $addToSet: { readBy: new Types.ObjectId(adminId) } },
  );
  if (result.matchedCount === 0) {
    throw notFound('Notification');
  }
}

export async function markAllRead(adminId: string): Promise<void> {
  const reader = new Types.ObjectId(adminId);
  await Notification.updateMany({ readBy: { $ne: reader } }, { $addToSet: { readBy: reader } });
}
