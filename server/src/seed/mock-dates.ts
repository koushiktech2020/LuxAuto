/*
 * The sample data was written for a UI mock where "today" was 28 Sep 2025 and times read like
 * "5 min ago". These helpers turn that text into real dates *relative to now*, so freshly
 * seeded data always looks current and the "last 30 days" statistics have something to count.
 */

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const MINUTE_MS = 60_000;

/** The day the original sample data treats as today. */
const ANCHOR_DAY = Date.UTC(2025, 8, 28);

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

const startOfDay = (date: Date) =>
  Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());

/** "09:00" on the given day (UTC). */
function atTime(day: number, time: string | undefined, fallbackHour = 12): number {
  const [hours, minutes] = time ? time.split(':').map(Number) : [fallbackHour, 0];
  return day + (hours ?? fallbackHour) * HOUR_MS + (minutes ?? 0) * MINUTE_MS;
}

/**
 * Understands what the sample data uses: "28 Sep 2025", "01 Oct 2025, 09:00", "Today, 09:00",
 * "Tomorrow, 07:00", "Yesterday", "Today", "5 min ago", "3 hours ago", "2 days ago",
 * "3 weeks ago". Past values never land in the future.
 */
export function fromMock(text: string, now: Date = new Date()): Date {
  const [head = '', time] = text.split(',').map((part) => part.trim());
  const today = startOfDay(now);
  let target: number;
  let allowFuture = false;

  const calendar = /^(\d{1,2}) ([A-Za-z]{3}) (\d{4})$/.exec(head);
  const ago = /^(\d+) (min|hour|day|week)s? ago$/i.exec(head);

  if (calendar) {
    const month = MONTHS.indexOf((calendar[2] ?? '').toLowerCase());
    const day = Date.UTC(Number(calendar[3]), month, Number(calendar[1]));
    // Same distance from "today" as in the original data, measured from the real today.
    target = atTime(today - (ANCHOR_DAY - day), time);
    allowFuture = day > ANCHOR_DAY; // upcoming schedule runs stay upcoming
  } else if (ago) {
    const unit = { min: MINUTE_MS, hour: HOUR_MS, day: DAY_MS, week: 7 * DAY_MS }[
      (ago[2] ?? 'day').toLowerCase() as 'min' | 'hour' | 'day' | 'week'
    ];
    target = now.getTime() - Number(ago[1]) * unit;
  } else if (/^today$/i.test(head)) {
    target = time ? atTime(today, time) : now.getTime() - HOUR_MS;
  } else if (/^yesterday$/i.test(head)) {
    target = time ? atTime(today - DAY_MS, time) : now.getTime() - DAY_MS;
  } else if (/^tomorrow$/i.test(head)) {
    return new Date(atTime(today + DAY_MS, time, 9));
  } else {
    throw new Error(`Cannot read sample date "${text}"`);
  }

  // Anything that already happened must not land in the future (e.g. "Today" at 12:00).
  return new Date(allowFuture ? target : Math.min(target, now.getTime()));
}

/** `date` moved back by `hours`. */
export const hoursBefore = (date: Date, hours: number) =>
  new Date(date.getTime() - hours * HOUR_MS);

export const daysBefore = (date: Date, days: number) => new Date(date.getTime() - days * DAY_MS);

/** Both Mongoose timestamps, for inserts that must keep a chosen date. */
export const stamp = (createdAt: Date, updatedAt: Date = createdAt) => ({ createdAt, updatedAt });
