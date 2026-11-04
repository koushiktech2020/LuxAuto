import { conflict, notFound } from '../../common/errors';
import { paginate, searchFilter } from '../../common/pagination';
import { Order } from '../orders/order.model';
import * as notifications from '../notifications/notification.service';
import { User } from './user.model';
import type { CreateUserBody, ListUsersQuery, UpdateUserBody } from './user.schema';

export function list(query: ListUsersQuery) {
  const { q, status, role } = query;
  return paginate(
    User,
    {
      ...searchFilter(q, ['name', 'email', 'role']),
      ...(status && { status }),
      ...(role && { role }),
    },
    query,
  );
}

export async function getById(id: string) {
  const user = await User.findById(id);
  if (!user) {
    throw notFound('User');
  }
  return user;
}

export async function create(input: CreateUserBody) {
  const user = await User.create(input);
  await notifications.publish({
    kind: 'signup',
    icon: 'users',
    title: 'New user registered',
    text: `${user.name} joined as a ${user.role.toLowerCase()}.`,
  });
  return user;
}

export async function update(id: string, patch: UpdateUserBody) {
  const user = await User.findByIdAndUpdate(id, patch, {
    returnDocument: 'after',
    runValidators: true,
  });
  if (!user) {
    throw notFound('User');
  }
  return user;
}

export async function remove(id: string): Promise<void> {
  if (await Order.exists({ customerId: id })) {
    throw conflict('This user has orders and cannot be deleted. Mark them as Inactive instead.');
  }
  const user = await User.findByIdAndDelete(id);
  if (!user) {
    throw notFound('User');
  }
}
