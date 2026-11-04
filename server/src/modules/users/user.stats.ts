import { measure, statCard, weekly, type StatCard } from '../../common/stats';
import { User } from './user.model';

export async function getUserStats(): Promise<StatCard[]> {
  const count = (status?: string) =>
    measure({ model: User, dateField: 'createdAt', match: status ? { status } : {} });
  const [total, active, suspended] = await Promise.all([
    count(),
    count('Active'),
    count('Suspended'),
  ]);

  return [
    statCard(
      { id: 'total', title: 'Total Users', format: 'number', icon: 'users', highlighted: true },
      total,
      'total',
    ),
    statCard(
      { id: 'active', title: 'Active Users', format: 'number', icon: 'check' },
      active,
      'total',
    ),
    statCard(
      {
        id: 'new',
        title: 'New This Week',
        format: 'number',
        icon: 'plus',
        caption: 'vs last week',
      },
      weekly(total),
      'period',
    ),
    statCard(
      { id: 'suspended', title: 'Suspended', format: 'number', icon: 'lock' },
      suspended,
      'total',
    ),
  ];
}
