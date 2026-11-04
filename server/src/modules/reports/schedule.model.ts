import { model } from 'mongoose';
import { createSchema } from '../../db/schema';

export const SCHEDULE_FREQUENCIES = ['Daily', 'Weekly', 'Monthly'] as const;
export const SCHEDULE_STATUSES = ['Active', 'Paused'] as const;
export type ScheduleFrequency = (typeof SCHEDULE_FREQUENCIES)[number];
export type ScheduleStatus = (typeof SCHEDULE_STATUSES)[number];

/**
 * A recurring report. This records *what should run when*; nothing in this API executes the
 * schedule or sends the email yet, that needs a job runner and a mail provider.
 */
export interface IScheduledReport {
  name: string;
  frequency: ScheduleFrequency;
  nextRunAt: Date;
  recipients: string;
  status: ScheduleStatus;
}

const scheduleSchema = createSchema<IScheduledReport>({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  frequency: { type: String, enum: SCHEDULE_FREQUENCIES, required: true },
  nextRunAt: { type: Date, required: true },
  recipients: { type: String, required: true, trim: true, maxlength: 200 },
  status: { type: String, enum: SCHEDULE_STATUSES, default: 'Active' },
});

scheduleSchema.index({ status: 1, nextRunAt: 1 });

export const ScheduledReport = model<IScheduledReport>('ScheduledReport', scheduleSchema);
