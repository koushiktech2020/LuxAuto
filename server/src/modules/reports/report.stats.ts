import { measure, statCard, type StatCard } from '../../common/stats';
import { Report, ReportRun } from './report.model';
import { ScheduledReport } from './schedule.model';

export async function getReportStats(): Promise<StatCard[]> {
  const [runs, rows, schedules, catalog] = await Promise.all([
    measure({ model: ReportRun, dateField: 'createdAt' }),
    measure({ model: ReportRun, dateField: 'createdAt', sumField: 'rowCount' }),
    measure({ model: ScheduledReport, dateField: 'createdAt', match: { status: 'Active' } }),
    measure({ model: Report, dateField: 'createdAt' }),
  ]);

  return [
    statCard(
      {
        id: 'generated',
        title: 'Reports Generated',
        format: 'number',
        icon: 'reports',
        highlighted: true,
      },
      runs,
      'period',
    ),
    statCard(
      { id: 'scheduled', title: 'Active Schedules', format: 'number', icon: 'calendar' },
      schedules,
      'total',
    ),
    statCard(
      { id: 'rows', title: 'Rows Exported', format: 'number', icon: 'download' },
      rows,
      'period',
    ),
    statCard(
      { id: 'available', title: 'Report Types', format: 'number', icon: 'content' },
      catalog,
      'total',
    ),
  ];
}
