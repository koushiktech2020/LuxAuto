import { Schema, Types, model } from 'mongoose';
import { createSchema } from '../../db/schema';

export const REPORT_KEYS = [
  'sales',
  'inventory',
  'customers',
  'revenue',
  'leads',
  'support',
] as const;
export const REPORT_FORMATS = ['PDF', 'XLSX', 'CSV'] as const;
export type ReportKey = (typeof REPORT_KEYS)[number];
export type ReportFormat = (typeof REPORT_FORMATS)[number];

/** A report the business can generate; `key` says which data it is built from. */
export interface IReport {
  key: ReportKey;
  title: string;
  description: string;
  icon: string;
  formats: ReportFormat[];
  lastGeneratedAt?: Date;
}

const reportSchema = createSchema<IReport>({
  key: { type: String, enum: REPORT_KEYS, required: true },
  title: { type: String, required: true, trim: true },
  description: { type: String, required: true, trim: true },
  icon: { type: String, required: true },
  formats: { type: [{ type: String, enum: REPORT_FORMATS }], default: ['CSV'] },
  lastGeneratedAt: Date,
});

reportSchema.index({ key: 1 }, { unique: true });

export const Report = model<IReport>('Report', reportSchema);

/** One generated file: what feeds the "reports generated" statistics. */
export interface IReportRun {
  reportId: Types.ObjectId;
  format: ReportFormat;
  /** Absent for runs that no signed-in admin started (sample data, future schedules). */
  generatedBy?: Types.ObjectId;
  rowCount: number;
}

const reportRunSchema = createSchema<IReportRun>({
  reportId: { type: Schema.Types.ObjectId, ref: 'Report', required: true, index: true },
  format: { type: String, enum: REPORT_FORMATS, required: true },
  generatedBy: { type: Schema.Types.ObjectId, ref: 'Admin' },
  rowCount: { type: Number, default: 0, min: 0 },
});

export const ReportRun = model<IReportRun>('ReportRun', reportRunSchema);
