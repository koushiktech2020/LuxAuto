import type { Model, PipelineStage } from 'mongoose';

/** The shape the dashboard's stat cards render; the server decides every number on them. */
export interface StatCard {
  id: string;
  title: string;
  value: number;
  format: 'number' | 'currency' | 'percent';
  /** Change in percent (or percentage points for rates) against the previous period. */
  change: number;
  icon: string;
  /** Eight weekly data points, oldest first, for the sparkline. */
  trend: number[];
  highlighted?: boolean;
  caption?: string;
  /** Shown instead of the formatted value, e.g. "1h 12m". */
  display?: string;
}

const DAY_MS = 86_400_000;
const TREND_WEEKS = 8;

/** One measurement over time: the all-time figure, two 30-day windows and the weekly trend. */
export interface Series {
  total: number;
  last30: number;
  prev30: number;
  /** Oldest week first. */
  weekly: number[];
}

export interface Measure {
  // The helper works on any collection, so the document type is irrelevant here.
  model: Model<any>;
  /** The date that places a record in time (when it was listed, ordered, created...). */
  dateField: string;
  match?: Record<string, unknown>;
  /** Sum this field instead of counting records. */
  sumField?: string;
  /** Any other `$group` accumulator, e.g. `{ $avg: ... }`; wins over `sumField`. */
  accumulator?: Record<string, unknown>;
}

interface Bucket {
  _id: number;
  v: number;
}

const pick = (rows: Bucket[], index: number) => rows.find((row) => row._id === index)?.v ?? 0;

/** Counts (or sums) records in a single aggregation: all-time, 30-day windows and weekly. */
export async function measure(spec: Measure, now: Date = new Date()): Promise<Series> {
  const { model, dateField, match = {}, sumField, accumulator } = spec;
  const accumulate = accumulator ?? (sumField ? { $sum: `$${sumField}` } : { $sum: 1 });
  const age = { $subtract: [now, `$${dateField}`] };
  const since = (days: number) => ({
    [dateField]: { $gte: new Date(now.getTime() - days * DAY_MS) },
  });
  const bucketsOf = (windowDays: number) => [
    { $group: { _id: { $floor: { $divide: [age, windowDays * DAY_MS] } }, v: accumulate } },
  ];

  const pipeline = [
    { $match: match },
    {
      $facet: {
        total: [{ $group: { _id: null, v: accumulate } }],
        monthly: [{ $match: since(60) }, ...bucketsOf(30)],
        weekly: [{ $match: since(TREND_WEEKS * 7) }, ...bucketsOf(7)],
      },
    },
  ] as unknown as PipelineStage[];

  const [facets] = await model.aggregate<{
    total: { v: number }[];
    monthly: Bucket[];
    weekly: Bucket[];
  }>(pipeline);

  return {
    total: facets?.total[0]?.v ?? 0,
    last30: pick(facets?.monthly ?? [], 0),
    prev30: pick(facets?.monthly ?? [], 1),
    weekly: Array.from({ length: TREND_WEEKS }, (_, i) =>
      pick(facets?.weekly ?? [], TREND_WEEKS - 1 - i),
    ),
  };
}

/** The last week against the week before, for "this week" cards (use with mode `period`). */
export const weekly = (series: Series): Series => ({
  ...series,
  last30: series.weekly[TREND_WEEKS - 1] ?? 0,
  prev30: series.weekly[TREND_WEEKS - 2] ?? 0,
});

/** One measurement divided by another, point by point (e.g. won leads / all leads). */
export function ratio(numerator: Series, denominator: Series, scale = 100): Series {
  const divide = (n: number, d: number) => (d === 0 ? 0 : (n / d) * scale);
  return {
    total: divide(numerator.total, denominator.total),
    last30: divide(numerator.last30, denominator.last30),
    prev30: divide(numerator.prev30, denominator.prev30),
    weekly: numerator.weekly.map((n, i) => divide(n, denominator.weekly[i] ?? 0)),
  };
}

/**
 * How a series becomes a card:
 * - `total`:  all-time figure; change is the growth the last 30 days added to it.
 * - `period`: the last 30 days; change is against the 30 days before.
 * - `rate`:   an all-time percentage; change is in percentage points.
 * - `level`:  an all-time average; change compares the two 30-day windows.
 */
export type StatMode = 'total' | 'period' | 'rate' | 'level';

const percentChange = (current: number, previous: number) =>
  previous === 0 ? (current > 0 ? 100 : 0) : Math.round(((current - previous) / previous) * 100);

export function statCard(
  card: Pick<StatCard, 'id' | 'title' | 'format' | 'icon'> &
    Partial<Pick<StatCard, 'highlighted' | 'caption'>>,
  series: Series,
  mode: StatMode,
): StatCard {
  const { total, last30, prev30, weekly } = series;
  let value = total;
  let change: number;

  switch (mode) {
    case 'total': {
      const before = total - last30;
      change = before > 0 ? Math.round((last30 / before) * 100) : last30 > 0 ? 100 : 0;
      break;
    }
    case 'period':
      value = last30;
      change = percentChange(last30, prev30);
      break;
    case 'rate':
      change = Math.round(last30 - prev30);
      break;
    case 'level':
      change = percentChange(last30, prev30);
      break;
  }

  return { ...card, value: Math.round(value), change, trend: weekly.map(Math.round) };
}
