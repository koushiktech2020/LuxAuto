import { badRequest, notFound, notImplemented } from '../../common/errors';
import { toCsv } from '../../common/csv';
import { paginate, searchFilter } from '../../common/pagination';
import { Report, ReportRun, type ReportFormat } from './report.model';
import { REPORT_SOURCES } from './report.sources';
import { ScheduledReport, type ScheduleFrequency } from './schedule.model';
import type { CreateScheduleBody, ListSchedulesQuery, UpdateScheduleBody } from './report.schema';

export const listReports = () => Report.find().sort({ createdAt: 1 });

export interface GeneratedFile {
  filename: string;
  contentType: string;
  body: string;
}

/**
 * Builds a report file from the current data and records the run. Only CSV is produced for
 * now; PDF and XLSX are listed on reports that offer them but answer 501 until implemented.
 */
export async function generate(
  id: string,
  format: ReportFormat,
  adminId: string,
  now: Date = new Date(),
): Promise<GeneratedFile> {
  const report = await Report.findById(id);
  if (!report) {
    throw notFound('Report');
  }
  if (!report.formats.includes(format)) {
    throw badRequest(`${report.title} is not available as ${format}`);
  }
  if (format !== 'CSV') {
    throw notImplemented(`${format} export is not available yet, download the CSV instead`);
  }

  const source = REPORT_SOURCES[report.key];
  const rows = await source.rows();
  const body = `﻿${toCsv(rows, source.columns)}`; // BOM so Excel reads UTF-8 correctly

  await Promise.all([
    ReportRun.create({ reportId: report._id, format, generatedBy: adminId, rowCount: rows.length }),
    Report.updateOne({ _id: report._id }, { $set: { lastGeneratedAt: now } }),
  ]);

  return {
    filename: `${report.key}-report-${now.toISOString().slice(0, 10)}.csv`,
    contentType: 'text/csv; charset=utf-8',
    body,
  };
}

/** The next natural slot for a recurring report, in UTC. */
export function defaultNextRun(frequency: ScheduleFrequency, from: Date = new Date()): Date {
  const next = new Date(from);
  switch (frequency) {
    case 'Daily':
      next.setUTCDate(next.getUTCDate() + 1);
      next.setUTCHours(7, 0, 0, 0);
      break;
    case 'Weekly':
      // Next Monday.
      next.setUTCDate(next.getUTCDate() + ((8 - next.getUTCDay()) % 7 || 7));
      next.setUTCHours(8, 0, 0, 0);
      break;
    case 'Monthly':
      next.setUTCMonth(next.getUTCMonth() + 1, 1);
      next.setUTCHours(9, 0, 0, 0);
      break;
  }
  return next;
}

export function listSchedules(query: ListSchedulesQuery) {
  const { q, status, frequency } = query;
  return paginate(
    ScheduledReport,
    {
      ...searchFilter(q, ['name', 'recipients']),
      ...(status && { status }),
      ...(frequency && { frequency }),
    },
    query,
  );
}

export function createSchedule(input: CreateScheduleBody) {
  return ScheduledReport.create({
    ...input,
    nextRunAt: input.nextRunAt ?? defaultNextRun(input.frequency),
  });
}

export async function updateSchedule(id: string, patch: UpdateScheduleBody) {
  const schedule = await ScheduledReport.findByIdAndUpdate(id, patch, {
    returnDocument: 'after',
    runValidators: true,
  });
  if (!schedule) {
    throw notFound('Schedule');
  }
  return schedule;
}

export async function removeSchedule(id: string): Promise<void> {
  const schedule = await ScheduledReport.findByIdAndDelete(id);
  if (!schedule) {
    throw notFound('Schedule');
  }
}
