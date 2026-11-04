import { z } from 'zod';
import { atLeastOne, listQuery, optionalEnum, text } from '../../common/validation';
import { REPORT_FORMATS } from './report.model';
import { SCHEDULE_FREQUENCIES, SCHEDULE_STATUSES } from './schedule.model';

export const downloadQuery = z.object({ format: z.enum(REPORT_FORMATS).default('CSV') });

const scheduleFields = {
  name: text(80),
  frequency: z.enum(SCHEDULE_FREQUENCIES),
  recipients: text(200),
  status: z.enum(SCHEDULE_STATUSES),
  nextRunAt: z.coerce.date(),
};

export const createScheduleBody = z.strictObject({
  ...scheduleFields,
  status: scheduleFields.status.default('Active'),
  // Left out, the first run is the next natural slot for the frequency.
  nextRunAt: scheduleFields.nextRunAt.optional(),
});

export const updateScheduleBody = atLeastOne(scheduleFields);

export const listSchedulesQuery = listQuery({
  sortable: ['nextRunAt', 'name', 'frequency', 'status', 'createdAt'],
  defaultSort: 'nextRunAt',
  filters: {
    status: optionalEnum(SCHEDULE_STATUSES),
    frequency: optionalEnum(SCHEDULE_FREQUENCIES),
  },
});

export type DownloadQuery = z.infer<typeof downloadQuery>;
export type CreateScheduleBody = z.infer<typeof createScheduleBody>;
export type UpdateScheduleBody = z.infer<typeof updateScheduleBody>;
export type ListSchedulesQuery = z.infer<typeof listSchedulesQuery>;
