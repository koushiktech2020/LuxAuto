import { measure, ratio, statCard, type StatCard } from '../../common/stats';
import { Lead } from './lead.model';

export async function getCrmStats(now: Date = new Date()): Promise<StatCard[]> {
  const leads = (match: Record<string, unknown> = {}, sumField?: string, dateField = 'createdAt') =>
    measure({ model: Lead, dateField, match, sumField }, now);

  const [open, all, won, pipeline, followUps] = await Promise.all([
    leads({ won: false }),
    leads(),
    leads({ won: true }),
    leads({ won: false }, 'value'),
    leads({ won: false, followUpAt: { $lte: now } }, undefined, 'followUpAt'),
  ]);

  return [
    statCard(
      { id: 'leads', title: 'Open Leads', format: 'number', icon: 'crm', highlighted: true },
      open,
      'total',
    ),
    statCard(
      { id: 'conversion', title: 'Conversion Rate', format: 'percent', icon: 'trendUp' },
      ratio(won, all),
      'rate',
    ),
    statCard(
      {
        id: 'followups',
        title: 'Follow-ups Due',
        format: 'number',
        icon: 'clock',
        caption: 'vs last week',
      },
      followUps,
      'total',
    ),
    statCard(
      { id: 'pipeline', title: 'Pipeline Value', format: 'currency', icon: 'dollar' },
      pipeline,
      'total',
    ),
  ];
}
