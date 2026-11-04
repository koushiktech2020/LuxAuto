import { measure, ratio, statCard, type StatCard } from '../../common/stats';
import { Order } from './order.model';

const ACTIVE = { status: { $ne: 'Cancelled' } };

export async function getOrderStats(): Promise<StatCard[]> {
  const [orders, revenue, pending] = await Promise.all([
    measure({ model: Order, dateField: 'orderedAt', match: ACTIVE }),
    measure({ model: Order, dateField: 'orderedAt', match: ACTIVE, sumField: 'amount' }),
    measure({ model: Order, dateField: 'orderedAt', match: { status: 'Pending' } }),
  ]);

  return [
    statCard(
      {
        id: 'orders',
        title: 'Orders This Month',
        format: 'number',
        icon: 'orders',
        highlighted: true,
      },
      orders,
      'period',
    ),
    statCard(
      { id: 'revenue', title: 'Sales Revenue', format: 'currency', icon: 'dollar' },
      revenue,
      'period',
    ),
    statCard(
      { id: 'aov', title: 'Avg. Order Value', format: 'currency', icon: 'trendUp' },
      ratio(revenue, orders, 1),
      'level',
    ),
    statCard(
      {
        id: 'pending',
        title: 'Pending Orders',
        format: 'number',
        icon: 'clock',
        caption: 'vs last month',
      },
      pending,
      'total',
    ),
  ];
}

interface Share {
  label: string;
  value: number;
}

/** Each value's share of all non-cancelled orders, in whole percent, biggest first. */
async function shareBy(field: 'channel' | 'payment'): Promise<Share[]> {
  const groups = await Order.aggregate<{ _id: string; count: number }>([
    { $match: ACTIVE },
    { $group: { _id: `$${field}`, count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } },
  ]);
  const total = groups.reduce((sum, group) => sum + group.count, 0);
  return groups.map((group) => ({
    label: group._id,
    value: total === 0 ? 0 : Math.round((group.count / total) * 100),
  }));
}

/** The two breakdowns shown beside the orders table. */
export async function getOrderInsights() {
  const [salesByChannel, paymentMix] = await Promise.all([shareBy('channel'), shareBy('payment')]);
  return { salesByChannel, paymentMix };
}
