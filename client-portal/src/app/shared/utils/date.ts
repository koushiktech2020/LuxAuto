/** "26 Oct 2026", the format the tables use for dates. */
export function formatShort(date: Date): string {
  return date
    .toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    .replace(',', '');
}

export function todayShort(): string {
  return formatShort(new Date());
}

/** A Date as the "YYYY-MM-DD" text an <input type="date"> uses (in local time). */
export function toDateInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * An ISO date as people say it: "Just now", "5 min ago", "3 hours ago", "Yesterday", "12 days ago",
 * "3 weeks ago", and the plain date once it is older than about two months.
 */
export function timeAgo(value: string | Date, now: Date = new Date()): string {
  const then = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(then.getTime())) {
    return '';
  }
  const elapsed = now.getTime() - then.getTime();
  const plural = (count: number, unit: string) => `${count} ${unit}${count === 1 ? '' : 's'} ago`;

  if (elapsed < MINUTE) return 'Just now'; // also covers a clock that is slightly ahead
  if (elapsed < HOUR) return `${Math.floor(elapsed / MINUTE)} min ago`;
  if (elapsed < DAY) return plural(Math.floor(elapsed / HOUR), 'hour');
  const days = Math.floor(elapsed / DAY);
  if (days === 1) return 'Yesterday';
  if (days < 14) return plural(days, 'day');
  if (days < 60) return plural(Math.floor(days / 7), 'week');
  return formatShort(then);
}
