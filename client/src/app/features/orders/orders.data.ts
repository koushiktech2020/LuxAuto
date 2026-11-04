import { BadgeTone } from '@app/shared/ui/badge/badge';
import { TableColumn } from '@app/shared/ui/data-table/data-table';
import { ProgressItem } from '@app/shared/ui/progress-list/progress-list';

export const ORDER_STATUSES = ['Pending', 'Processing', 'Delivered', 'Cancelled'] as const;
export const ORDER_PAYMENTS = ['Full payment', 'Finance', 'Lease'] as const;
export const ORDER_CHANNELS = ['Showroom', 'Website', 'Referrals', 'Auctions'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type OrderPayment = (typeof ORDER_PAYMENTS)[number];
export type OrderChannel = (typeof ORDER_CHANNELS)[number];

/**
 * An order as the API returns it. `id` is the database id; `number` ("#ORD-2042") is what people
 * quote. The customer and car names are kept as they were when the order was placed.
 */
export interface Order {
  id: string;
  number: string;
  customerId: string;
  customerName: string;
  carId: string;
  carLabel: string;
  carBrand: string;
  amount: number;
  payment: OrderPayment;
  status: OrderStatus;
  channel: OrderChannel;
  orderedAt: string;
  createdAt: string;
  updatedAt: string;
}

/** What the form collects, and what is sent to create an order. */
export interface OrderDraft {
  customerId: string;
  carId: string;
  amount: number;
  payment: OrderPayment;
  status: OrderStatus;
  channel: OrderChannel;
}

/** A person who can be picked as the customer of an order. */
export interface CustomerChoice {
  id: string;
  name: string;
  email: string;
  role: string;
}

/** A car that can be put on an order, labelled the way orders name them ("Ferrari 296 GTB"). */
export interface CarChoice {
  id: string;
  label: string;
  price: number;
}

/** The two breakdowns shown beside the orders table. */
export interface OrderInsights {
  salesByChannel: ProgressItem[];
  paymentMix: ProgressItem[];
}

export const ORDER_COLUMNS: readonly TableColumn<Order>[] = [
  { key: 'number', label: 'Order', type: 'title' },
  { key: 'customerName', label: 'Customer', type: 'user' },
  { key: 'carLabel', label: 'Car' },
  { key: 'amount', label: 'Amount', type: 'currency' },
  { key: 'payment', label: 'Payment', type: 'muted' },
  { key: 'status', label: 'Status', type: 'status' },
  { key: 'orderedAt', label: 'Date', type: 'date' },
];

export const ORDER_TONES: Record<string, BadgeTone> = {
  Delivered: 'success',
  Processing: 'info',
  Pending: 'warning',
  Cancelled: 'danger',
};
