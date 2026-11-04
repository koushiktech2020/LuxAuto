import { IconName } from '@app/shared/icons/icons';
import { BadgeTone } from '@app/shared/ui/badge/badge';
import { TableColumn } from '@app/shared/ui/data-table/data-table';

export const REPORT_FORMATS = ['PDF', 'XLSX', 'CSV'] as const;
export type ReportFormat = (typeof REPORT_FORMATS)[number];

/** A report that can be generated, as the API returns it. Dates are ISO strings. */
export interface Report {
  id: string;
  key: string;
  title: string;
  description: string;
  icon: IconName;
  formats: readonly ReportFormat[];
  /** Absent until the report has been generated once. */
  lastGeneratedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export const SCHEDULE_FREQUENCIES = ['Daily', 'Weekly', 'Monthly'] as const;
export const SCHEDULE_STATUSES = ['Active', 'Paused'] as const;
export type ScheduleFrequency = (typeof SCHEDULE_FREQUENCIES)[number];
export type ScheduleStatus = (typeof SCHEDULE_STATUSES)[number];

/** A recurring report as the API returns it. Dates are ISO strings. */
export interface ScheduledReport {
  id: string;
  name: string;
  frequency: ScheduleFrequency;
  nextRunAt: string;
  recipients: string;
  status: ScheduleStatus;
  createdAt: string;
  updatedAt: string;
}

/** What the form collects, and what is sent to create or change a schedule. */
export type ScheduleDraft = Pick<
  ScheduledReport,
  'name' | 'frequency' | 'nextRunAt' | 'recipients' | 'status'
>;

export const SCHEDULE_COLUMNS: readonly TableColumn<ScheduledReport>[] = [
  { key: 'name', label: 'Report', type: 'title' },
  { key: 'frequency', label: 'Frequency' },
  { key: 'nextRunAt', label: 'Next run', type: 'datetime' },
  { key: 'recipients', label: 'Recipients', type: 'muted' },
  { key: 'status', label: 'Status', type: 'status' },
];

export const SCHEDULE_TONES: Record<string, BadgeTone> = {
  Active: 'success',
  Paused: 'neutral',
};
