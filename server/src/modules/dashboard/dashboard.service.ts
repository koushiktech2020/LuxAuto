import { measure, statCard, type StatCard } from '../../common/stats';
import { Car } from '../cars/car.model';
import { Order } from '../orders/order.model';
import { Transaction } from '../transactions/transaction.model';
import { User } from '../users/user.model';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_MS = 86_400_000;

export async function getDashboardStats(): Promise<StatCard[]> {
  const [cars, users, transactions, revenue] = await Promise.all([
    measure({ model: Car, dateField: 'listedAt' }),
    measure({ model: User, dateField: 'createdAt', match: { status: 'Active' } }),
    measure({ model: Transaction, dateField: 'occurredAt' }),
    measure({
      model: Order,
      dateField: 'orderedAt',
      match: { status: { $ne: 'Cancelled' } },
      sumField: 'amount',
    }),
  ]);

  return [
    statCard(
      { id: 'cars', title: 'Total Cars Listed', format: 'number', icon: 'car', highlighted: true },
      cars,
      'total',
    ),
    statCard(
      { id: 'users', title: 'Active Users', format: 'number', icon: 'users' },
      users,
      'total',
    ),
    statCard(
      { id: 'transactions', title: 'Total Transactions', format: 'number', icon: 'swap' },
      transactions,
      'total',
    ),
    statCard(
      { id: 'revenue', title: 'Revenue', format: 'currency', icon: 'dollar' },
      revenue,
      'period',
    ),
  ];
}

/** Orders per month of `year` (cancelled ones excluded), January to December. */
export async function getMonthlySales(year: number) {
  const rows = await Order.aggregate<{ _id: number; sales: number; revenue: number }>([
    {
      $match: {
        status: { $ne: 'Cancelled' },
        orderedAt: {
          $gte: new Date(Date.UTC(year, 0, 1)),
          $lt: new Date(Date.UTC(year + 1, 0, 1)),
        },
      },
    },
    {
      $group: {
        _id: { $month: { date: '$orderedAt', timezone: 'UTC' } },
        sales: { $sum: 1 },
        revenue: { $sum: '$amount' },
      },
    },
  ]);

  return {
    year,
    points: MONTHS.map((name, index) => {
      const row = rows.find((entry) => entry._id === index + 1);
      return { month: name.slice(0, 3), sales: row?.sales ?? 0, revenue: row?.revenue ?? 0 };
    }),
  };
}

export type GrowthPeriod = 'weekly' | 'monthly' | 'yearly';

interface GrowthBucket {
  label: string;
  name: string;
  start: Date;
  end: Date;
  /** The same instant one period earlier, for the comparison line. */
  earlierEnd: Date;
}

/** The time slices a growth chart draws for each period, ending with the one containing `now`. */
function growthBuckets(period: GrowthPeriod, now: Date): GrowthBucket[] {
  const startOfDay = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());

  if (period === 'weekly') {
    return Array.from({ length: 7 }, (_, i) => {
      const start = new Date(startOfDay - (6 - i) * DAY_MS);
      const end = new Date(start.getTime() + DAY_MS);
      const weekday = WEEKDAYS[start.getUTCDay()] ?? '';
      return {
        label: weekday,
        name: weekday,
        start,
        end,
        earlierEnd: new Date(end.getTime() - 7 * DAY_MS),
      };
    });
  }

  if (period === 'monthly') {
    // Ten three-day slices cover the last 30 days.
    return Array.from({ length: 10 }, (_, i) => {
      const end = new Date(startOfDay + DAY_MS - (9 - i) * 3 * DAY_MS);
      const start = new Date(end.getTime() - 3 * DAY_MS);
      const day = new Date(end.getTime() - DAY_MS).getUTCDate();
      return {
        label: String(day),
        name: `Day ${day}`,
        start,
        end,
        earlierEnd: new Date(end.getTime() - 30 * DAY_MS),
      };
    });
  }

  return Array.from({ length: 12 }, (_, i) => {
    const month = now.getUTCMonth() - (11 - i);
    const start = new Date(Date.UTC(now.getUTCFullYear(), month, 1));
    const end = new Date(Date.UTC(now.getUTCFullYear(), month + 1, 1));
    const name = MONTHS[start.getUTCMonth()] ?? '';
    return {
      label: name.slice(0, 3),
      name,
      start,
      end,
      earlierEnd: new Date(Date.UTC(now.getUTCFullYear() - 1, month + 1, 1)),
    };
  });
}

/**
 * Total users and sign-ups over time. One aggregation counts users between every instant the
 * chart needs, then the cumulative totals are worked out in memory.
 */
export async function getUserGrowth(period: GrowthPeriod, now: Date = new Date()) {
  const buckets = growthBuckets(period, now);

  const instants = [
    ...new Set(
      buckets.flatMap((b) => [b.start.getTime(), b.end.getTime(), b.earlierEnd.getTime()]),
    ),
  ].sort((a, b) => a - b);
  const first = new Date(instants[0] ?? 0);
  const last = new Date(instants[instants.length - 1] ?? 0);

  const [facets] = await User.aggregate<{
    before: { n: number }[];
    within: { _id: Date; n: number }[];
  }>([
    {
      $facet: {
        before: [{ $match: { createdAt: { $lt: first } } }, { $count: 'n' }],
        within: [
          { $match: { createdAt: { $gte: first, $lt: last } } },
          {
            $bucket: {
              groupBy: '$createdAt',
              boundaries: instants.map((t) => new Date(t)),
              output: { n: { $sum: 1 } },
            },
          },
        ],
      },
    },
  ]);

  // counts[k] = users created in [instants[k], instants[k + 1]).
  const counts = instants.map((t) => facets?.within.find((row) => row._id.getTime() === t)?.n ?? 0);
  const createdBefore = (instant: Date) => {
    const upTo = instants.indexOf(instant.getTime());
    return (facets?.before[0]?.n ?? 0) + counts.slice(0, upTo).reduce((sum, n) => sum + n, 0);
  };

  return buckets.map((bucket) => ({
    label: bucket.label,
    name: bucket.name,
    total: createdBefore(bucket.end),
    signups: createdBefore(bucket.end) - createdBefore(bucket.start),
    lastYear: createdBefore(bucket.earlierEnd),
  }));
}

/** Colours cycle by rank, so the biggest brand always gets the first one. */
const BRAND_COLORS = [
  { color: '#f7cd4f', textColor: '#1b1606' },
  { color: '#9b5cf6', textColor: '#ffffff' },
  { color: '#7ee65a', textColor: '#0f1d08' },
  { color: '#3f6ef0', textColor: '#ffffff' },
  { color: '#b79cf2', textColor: '#160d2b' },
] as const;

/** The five brands with the most orders and their share (percent) of all orders. */
export async function getTopBrands() {
  const groups = await Order.aggregate<{ _id: string; count: number }>([
    { $match: { status: { $ne: 'Cancelled' } } },
    { $group: { _id: '$carBrand', count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } },
  ]);
  const total = groups.reduce((sum, group) => sum + group.count, 0);

  return groups.slice(0, BRAND_COLORS.length).map((group, rank) => ({
    name: group._id,
    orders: group.count,
    share: total === 0 ? 0 : Math.round((group.count / total) * 100),
    ...BRAND_COLORS[rank],
  }));
}
