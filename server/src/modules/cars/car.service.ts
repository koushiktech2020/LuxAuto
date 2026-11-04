import { conflict, notFound } from '../../common/errors';
import { paginate, searchFilter } from '../../common/pagination';
import { Order } from '../orders/order.model';
import { Car } from './car.model';
import type { CreateCarBody, ListCarsQuery, UpdateCarBody } from './car.schema';

export function list(query: ListCarsQuery) {
  const { q, status, brand } = query;
  return paginate(
    Car,
    {
      ...searchFilter(q, ['name', 'brand']),
      ...(status && { status }),
      ...(brand && { brand }),
    },
    query,
  );
}

export async function getById(id: string) {
  const car = await Car.findById(id);
  if (!car) {
    throw notFound('Car');
  }
  return car;
}

export const create = (input: CreateCarBody) => Car.create(input);

export async function update(id: string, patch: UpdateCarBody) {
  const car = await Car.findByIdAndUpdate(id, patch, {
    returnDocument: 'after',
    runValidators: true,
  });
  if (!car) {
    throw notFound('Car');
  }
  return car;
}

export async function remove(id: string): Promise<void> {
  // Orders keep pointing at the car they were placed for, so a sold car cannot just vanish.
  if (await Order.exists({ carId: id })) {
    throw conflict('This car has orders and cannot be deleted. Mark it as Sold instead.');
  }
  const car = await Car.findByIdAndDelete(id);
  if (!car) {
    throw notFound('Car');
  }
}
