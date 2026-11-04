import { Schema, Types, model } from 'mongoose';
import { createSchema } from '../../db/schema';

export const ORDER_PAYMENTS = ['Full payment', 'Finance', 'Lease'] as const;
export const ORDER_STATUSES = ['Pending', 'Processing', 'Delivered', 'Cancelled'] as const;
export const ORDER_CHANNELS = ['Showroom', 'Website', 'Referrals', 'Auctions'] as const;
export type OrderPayment = (typeof ORDER_PAYMENTS)[number];
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type OrderChannel = (typeof ORDER_CHANNELS)[number];

/**
 * An order points at its customer and car, and also keeps their names as they were when the
 * order was placed, so history still reads correctly after a car is renamed or a user changes.
 */
export interface IOrder {
  /** Human-facing number such as "#ORD-2042"; `id` stays the database id. */
  number: string;
  customerId: Types.ObjectId;
  customerName: string;
  carId: Types.ObjectId;
  carLabel: string;
  carBrand: string;
  amount: number;
  payment: OrderPayment;
  status: OrderStatus;
  channel: OrderChannel;
  orderedAt: Date;
}

const orderSchema = createSchema<IOrder>({
  number: { type: String, required: true },
  customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  customerName: { type: String, required: true },
  carId: { type: Schema.Types.ObjectId, ref: 'Car', required: true, index: true },
  carLabel: { type: String, required: true },
  carBrand: { type: String, required: true },
  amount: { type: Number, required: true, min: 0 },
  payment: { type: String, enum: ORDER_PAYMENTS, default: 'Full payment' },
  status: { type: String, enum: ORDER_STATUSES, default: 'Pending' },
  channel: { type: String, enum: ORDER_CHANNELS, default: 'Showroom' },
  orderedAt: { type: Date, default: Date.now },
});

orderSchema.index({ number: 1 }, { unique: true });
orderSchema.index({ status: 1, orderedAt: -1 });

export const Order = model<IOrder>('Order', orderSchema);
