import { timeAgo } from '@app/shared/utils/date';

const NOW = new Date('2026-10-27T12:00:00Z');
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

describe('timeAgo', () => {
  it('says "Just now" for the last minute, and for a clock that is a little ahead', () => {
    expect(timeAgo(ago(0), NOW)).toBe('Just now');
    expect(timeAgo(ago(59_000), NOW)).toBe('Just now');
    expect(timeAgo(ago(-30_000), NOW)).toBe('Just now');
  });

  it('counts minutes and hours, singular and plural', () => {
    expect(timeAgo(ago(5 * MIN), NOW)).toBe('5 min ago');
    expect(timeAgo(ago(59 * MIN), NOW)).toBe('59 min ago');
    expect(timeAgo(ago(HOUR), NOW)).toBe('1 hour ago');
    expect(timeAgo(ago(3 * HOUR + 20 * MIN), NOW)).toBe('3 hours ago');
  });

  it('says "Yesterday" once, then counts days and weeks', () => {
    expect(timeAgo(ago(DAY + HOUR), NOW)).toBe('Yesterday');
    expect(timeAgo(ago(2 * DAY), NOW)).toBe('2 days ago');
    expect(timeAgo(ago(12 * DAY), NOW)).toBe('12 days ago');
    expect(timeAgo(ago(14 * DAY), NOW)).toBe('2 weeks ago');
    expect(timeAgo(ago(21 * DAY), NOW)).toBe('3 weeks ago');
  });

  it('switches to the plain date once it is about two months old', () => {
    expect(timeAgo(ago(59 * DAY), NOW)).toBe('8 weeks ago');
    expect(timeAgo('2026-08-01T10:00:00Z', NOW)).toBe('01 Aug 2026');
  });

  it('accepts a Date, and shows nothing for something that is not a date', () => {
    expect(timeAgo(new Date(NOW.getTime() - 2 * HOUR), NOW)).toBe('2 hours ago');
    expect(timeAgo('not a date', NOW)).toBe('');
  });
});
