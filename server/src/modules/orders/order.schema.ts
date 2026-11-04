import { z } from 'zod';
import { atLeastOne, listQuery, objectId, optionalEnum } from '../../common/validation';
import { ORDER_CHANNELS, ORDER_PAYMENTS, ORDER_STATUSES } from './order.model';

const fields = {
  customerId: objectId,
  carId: objectId,
  amount: z.number().positive().max(1_000_000_000),
  payment: z.enum(ORDER_PAYMENTS),
  status: z.enum(ORDER_STATUSES),
  channel: z.enum(ORDER_CHANNELS),
  orderedAt: z.coerce.date(),
};

export const createOrderBody = z.strictObject({
  customerId: fields.customerId,
  carId: fields.carId,
  // Left out, the amount is the car's asking price.
  amount: fields.amount.optional(),
  payment: fields.payment.default('Full payment'),
  status: fields.status.default('Pending'),
  channel: fields.channel.default('Showroom'),
  orderedAt: fields.orderedAt.optional(),
});

export const updateOrderBody = atLeastOne(fields);

export const listOrdersQuery = listQuery({
  sortable: ['orderedAt', 'number', 'customerName', 'carLabel', 'amount', 'payment', 'status'],
  defaultSort: 'orderedAt',
  filters: {
    status: optionalEnum(ORDER_STATUSES),
    payment: optionalEnum(ORDER_PAYMENTS),
    channel: optionalEnum(ORDER_CHANNELS),
  },
});

export type CreateOrderBody = z.infer<typeof createOrderBody>;
export type UpdateOrderBody = z.infer<typeof updateOrderBody>;
export type ListOrdersQuery = z.infer<typeof listOrdersQuery>;
