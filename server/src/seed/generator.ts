/*
 * Optional bulk data (`seed -- --volume 300`): enough customers, orders and payments, spread
 * over the last year, to make the dashboard charts and statistics look like a real business.
 * The generator is seeded, so the same volume always produces the same data.
 */

import type { HydratedDocument } from 'mongoose';
import { nextNumber } from '../db/sequence';
import type { ICar } from '../modules/cars/car.model';
import { ORDER_CHANNELS, ORDER_PAYMENTS, Order } from '../modules/orders/order.model';
import {
  TRANSACTION_METHODS,
  Transaction,
  type TransactionType,
} from '../modules/transactions/transaction.model';
import { User, type IUser, USER_ROLES } from '../modules/users/user.model';
import { daysBefore, stamp } from './mock-dates';

/** Small, fast, deterministic random numbers (mulberry32). */
function createRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST = [
  'Aditya',
  'Bhavna',
  'Chirag',
  'Devika',
  'Esha',
  'Farhan',
  'Gauri',
  'Harsh',
  'Isha',
  'Jay',
  'Kavya',
  'Laksh',
  'Mira',
  'Neel',
  'Ojas',
  'Pooja',
  'Qadir',
  'Riya',
  'Sahil',
  'Tanvi',
  'Uday',
  'Varun',
  'Zoya',
];
const LAST = [
  'Agarwal',
  'Banerjee',
  'Chatterjee',
  'Dutta',
  'Ghosh',
  'Gupta',
  'Kapoor',
  'Menon',
  'Nair',
  'Pillai',
  'Rao',
  'Saha',
  'Sharma',
  'Verma',
];

type Pick = <T>(items: readonly T[]) => T;

export interface GeneratedCounts {
  users: number;
  orders: number;
  transactions: number;
}

export async function generateBulkData(
  volume: number,
  cars: readonly HydratedDocument<ICar>[],
  now: Date = new Date(),
): Promise<GeneratedCounts> {
  const random = createRandom(2025);
  const pick: Pick = (items) => items[Math.floor(random() * items.length)] as never;
  // Biased towards recent dates, so sign-ups and sales trend upwards like a growing business.
  const daysAgo = () => Math.floor(365 * random() ** 1.6);
  const when = () => daysBefore(now, daysAgo() + random());

  // Running the generator again adds more people rather than colliding on e-mail addresses.
  const alreadyGenerated = await User.countDocuments({ email: /@bulk\.example$/ });

  const users = await User.insertMany(
    Array.from({ length: volume }, (_, i) => {
      const first = pick(FIRST);
      const last = pick(LAST);
      const joined = when();
      return {
        name: `${first} ${last}`,
        email: `${first}.${last}.${alreadyGenerated + i + 1}@bulk.example`.toLowerCase(),
        role: random() < 0.78 ? 'Buyer' : pick(USER_ROLES),
        status: random() < 0.82 ? 'Active' : pick(['Inactive', 'Pending', 'Suspended'] as const),
        lastActiveAt: new Date(
          Math.min(now.getTime(), joined.getTime() + random() * 40 * 86_400_000),
        ),
        ...stamp(joined),
      } satisfies Partial<IUser> & ReturnType<typeof stamp>;
    }),
    { timestamps: false },
  );

  const orderCount = Math.round(volume * 0.8);
  const orders = [];
  for (let i = 0; i < orderCount && cars.length > 0; i++) {
    const car = pick(cars);
    const customer = pick(users);
    const orderedAt = when();
    const roll = random();
    orders.push({
      number: await nextNumber('order'),
      customerId: customer._id,
      customerName: customer.name,
      carId: car._id,
      carLabel: `${car.brand} ${car.name}`,
      carBrand: car.brand,
      amount: Math.round(car.price * (0.96 + random() * 0.08)),
      payment: pick(ORDER_PAYMENTS),
      channel: pick(ORDER_CHANNELS),
      status:
        roll < 0.7
          ? 'Delivered'
          : roll < 0.82
            ? 'Processing'
            : roll < 0.93
              ? 'Pending'
              : 'Cancelled',
      orderedAt,
      ...stamp(orderedAt),
    });
  }
  await Order.insertMany(orders, { timestamps: false });

  const transactionCount = Math.round(volume * 1.2);
  const transactions = [];
  const OUT: TransactionType[] = ['Refund', 'Commission'];
  for (let i = 0; i < transactionCount; i++) {
    const type = pick(['Purchase', 'Deposit', 'Deposit', 'Refund', 'Commission'] as const);
    const occurredAt = when();
    const size = type === 'Purchase' ? 150_000 + random() * 250_000 : 2_000 + random() * 40_000;
    const roll = random();
    transactions.push({
      reference: await nextNumber('transaction'),
      type,
      party: pick(users).name,
      method: pick(TRANSACTION_METHODS),
      amount: Math.round(OUT.includes(type) ? -size / 5 : size),
      status: roll < 0.86 ? 'Completed' : roll < 0.95 ? 'Pending' : 'Failed',
      occurredAt,
      ...stamp(occurredAt),
    });
  }
  await Transaction.insertMany(transactions, { timestamps: false });

  return { users: users.length, orders: orders.length, transactions: transactions.length };
}
