import { measure, statCard, type Series, type StatCard } from '../../common/stats';
import { ACTIVE_TICKET_STATUSES, Ticket } from './ticket.model';

const MINUTE_MS = 60_000;

const scale = (series: Series, factor: number): Series => ({
  total: series.total * factor,
  last30: series.last30 * factor,
  prev30: series.prev30 * factor,
  weekly: series.weekly.map((value) => value * factor),
});

const formatDuration = (minutes: number) =>
  minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;

export async function getTicketStats(): Promise<StatCard[]> {
  const active = { status: { $in: ACTIVE_TICKET_STATUSES } };
  const [open, urgent, resolved, resolutionMs] = await Promise.all([
    measure({ model: Ticket, dateField: 'createdAt', match: active }),
    measure({ model: Ticket, dateField: 'createdAt', match: { ...active, priority: 'High' } }),
    measure({
      model: Ticket,
      dateField: 'resolvedAt',
      match: { resolvedAt: { $exists: true } },
    }),
    measure({
      model: Ticket,
      dateField: 'resolvedAt',
      match: { resolvedAt: { $exists: true } },
      accumulator: { $avg: { $subtract: ['$resolvedAt', '$createdAt'] } },
    }),
  ]);

  const resolution = statCard(
    {
      id: 'resolution',
      title: 'Avg. Resolution Time',
      format: 'number',
      icon: 'clock',
      caption: 'vs last month',
    },
    scale(resolutionMs, 1 / MINUTE_MS),
    'level',
  );

  return [
    statCard(
      {
        id: 'open',
        title: 'Open Tickets',
        format: 'number',
        icon: 'support',
        highlighted: true,
        caption: 'vs last week',
      },
      open,
      'total',
    ),
    statCard(
      { id: 'urgent', title: 'High Priority', format: 'number', icon: 'alert' },
      urgent,
      'total',
    ),
    statCard(
      {
        id: 'resolved',
        title: 'Resolved',
        format: 'number',
        icon: 'check',
        caption: 'vs last month',
      },
      resolved,
      'period',
    ),
    { ...resolution, display: formatDuration(resolution.value) },
  ];
}
