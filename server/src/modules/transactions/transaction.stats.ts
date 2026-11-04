import { measure, ratio, statCard, type StatCard } from '../../common/stats';
import { Transaction } from './transaction.model';

export async function getTransactionStats(): Promise<StatCard[]> {
  const count = (match: Record<string, unknown> = {}, sumField?: string) =>
    measure({ model: Transaction, dateField: 'occurredAt', match, sumField });

  const [all, volume, pending, completed, settled] = await Promise.all([
    count(),
    // Money that came in and went through, regardless of refunds and commissions paid out.
    count({ status: 'Completed', amount: { $gt: 0 } }, 'amount'),
    count({ status: 'Pending' }),
    count({ status: 'Completed' }),
    count({ status: { $in: ['Completed', 'Failed'] } }),
  ]);

  return [
    statCard(
      {
        id: 'count',
        title: 'Total Transactions',
        format: 'number',
        icon: 'swap',
        highlighted: true,
      },
      all,
      'total',
    ),
    statCard(
      { id: 'volume', title: 'Volume', format: 'currency', icon: 'dollar' },
      volume,
      'total',
    ),
    statCard(
      {
        id: 'pending',
        title: 'Pending',
        format: 'number',
        icon: 'clock',
        caption: 'vs last month',
      },
      pending,
      'total',
    ),
    statCard(
      { id: 'success', title: 'Success Rate', format: 'percent', icon: 'check' },
      ratio(completed, settled),
      'rate',
    ),
  ];
}
