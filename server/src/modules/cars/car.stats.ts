import { measure, statCard, type StatCard } from '../../common/stats';
import { Car } from './car.model';

export async function getCarStats(): Promise<StatCard[]> {
  const count = (status?: string) =>
    measure({ model: Car, dateField: 'listedAt', match: status ? { status } : {} });
  const [listed, available, reserved, sold] = await Promise.all([
    count(),
    count('Available'),
    count('Reserved'),
    count('Sold'),
  ]);

  return [
    statCard(
      { id: 'listed', title: 'Total Listed', format: 'number', icon: 'car', highlighted: true },
      listed,
      'total',
    ),
    statCard(
      { id: 'available', title: 'Available Now', format: 'number', icon: 'check' },
      available,
      'total',
    ),
    statCard(
      { id: 'reserved', title: 'Reserved', format: 'number', icon: 'clock' },
      reserved,
      'total',
    ),
    statCard({ id: 'sold', title: 'Sold', format: 'number', icon: 'dollar' }, sold, 'total'),
  ];
}
