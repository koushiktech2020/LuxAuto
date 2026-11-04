import type { HydratedDocument } from 'mongoose';
import { notFound, validationError } from '../../common/errors';
import { paginate, searchFilter } from '../../common/pagination';
import { nextNumber } from '../../db/sequence';
import { Car, type ICar } from '../cars/car.model';
import * as notifications from '../notifications/notification.service';
import { User, type IUser } from '../users/user.model';
import { Order, type IOrder } from './order.model';
import type { CreateOrderBody, ListOrdersQuery, UpdateOrderBody } from './order.schema';

export function list(query: ListOrdersQuery) {
  const { q, status, payment, channel } = query;
  return paginate(
    Order,
    {
      ...searchFilter(q, ['number', 'customerName', 'carLabel']),
      ...(status && { status }),
      ...(payment && { payment }),
      ...(channel && { channel }),
    },
    query,
  );
}

export async function getById(id: string) {
  const order = await Order.findById(id);
  if (!order) {
    throw notFound('Order');
  }
  return order;
}

/** A missing customer or car is a problem with the request body, not a missing route. */
async function lookup<T>(
  find: () => PromiseLike<T>,
  field: string,
  what: string,
): Promise<NonNullable<T>> {
  const found = await find();
  if (!found) {
    throw validationError('Request validation failed', [
      { path: `body.${field}`, message: `${what} not found` },
    ]);
  }
  return found;
}

const customerSnapshot = (user: HydratedDocument<IUser>) => ({
  customerId: user._id,
  customerName: user.name,
});

const carSnapshot = (car: HydratedDocument<ICar>) => ({
  carId: car._id,
  carLabel: `${car.brand} ${car.name}`,
  carBrand: car.brand,
});

export async function create(input: CreateOrderBody) {
  const { customerId, carId, amount, ...rest } = input;
  const [customer, car] = await Promise.all([
    lookup(() => User.findById(customerId), 'customerId', 'Customer'),
    lookup(() => Car.findById(carId), 'carId', 'Car'),
  ]);

  const order = await Order.create({
    ...rest,
    ...customerSnapshot(customer),
    ...carSnapshot(car),
    number: await nextNumber('order'),
    amount: amount ?? car.price,
  });

  await notifications.publish({
    kind: 'order',
    icon: 'orders',
    title: `New order ${order.number}`,
    text: `${order.customerName} booked a ${order.carLabel}.`,
  });
  return order;
}

export async function update(id: string, patch: UpdateOrderBody) {
  const { customerId, carId, ...rest } = patch;
  const changes: Partial<IOrder> = { ...rest };

  if (customerId) {
    Object.assign(
      changes,
      customerSnapshot(await lookup(() => User.findById(customerId), 'customerId', 'Customer')),
    );
  }
  if (carId) {
    Object.assign(changes, carSnapshot(await lookup(() => Car.findById(carId), 'carId', 'Car')));
  }

  const order = await Order.findByIdAndUpdate(id, changes, {
    returnDocument: 'after',
    runValidators: true,
  });
  if (!order) {
    throw notFound('Order');
  }
  return order;
}

export async function remove(id: string): Promise<void> {
  const order = await Order.findByIdAndDelete(id);
  if (!order) {
    throw notFound('Order');
  }
}
