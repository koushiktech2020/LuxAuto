import { describe, expect, it } from 'vitest';
import { csvCell, csvLine, toCsv } from '../src/common/csv';
import { measure, ratio, statCard } from '../src/common/stats';
import { Car } from '../src/modules/cars/car.model';
import { Order } from '../src/modules/orders/order.model';
import { User } from '../src/modules/users/user.model';
import { Admin } from '../src/modules/admins/admin.model';
import { Role } from '../src/modules/roles/role.model';
import { seedAccount } from '../src/seed/admin';
import { fromMock } from '../src/seed/mock-dates';
import { seedRoles, SUPER_ADMIN } from '../src/seed/roles';
import { seedSampleData } from '../src/seed/sample';
import { useDatabase } from './helpers';

const DAY = 86_400_000;
const NOW = new Date('2026-10-27T10:00:00Z');

describe('mock dates', () => {
  it('keeps the original distance from "today"', () => {
    const day = (text: string) => Math.round((NOW.getTime() - fromMock(text, NOW).getTime()) / DAY);

    expect(day('12 Sep 2025')).toBe(16); // 28 Sep 2025 was "today" in the mock
    expect(day('14 Jan 2025')).toBe(257);
    expect(fromMock('28 Sep 2025', NOW).getUTCDate()).toBe(27);
  });

  it('reads relative times', () => {
    expect(NOW.getTime() - fromMock('5 min ago', NOW).getTime()).toBe(5 * 60_000);
    expect(NOW.getTime() - fromMock('3 hours ago', NOW).getTime()).toBe(3 * 3_600_000);
    expect(NOW.getTime() - fromMock('2 weeks ago', NOW).getTime()).toBe(14 * DAY);
    expect(NOW.getTime() - fromMock('Yesterday', NOW).getTime()).toBe(DAY);
  });

  it('never puts something that already happened in the future', () => {
    expect(fromMock('Today, 23:30', NOW).getTime()).toBeLessThanOrEqual(NOW.getTime());
    expect(fromMock('Today', NOW).getTime()).toBeLessThan(NOW.getTime());
  });

  it('keeps upcoming schedule runs upcoming', () => {
    expect(fromMock('01 Oct 2025, 09:00', NOW).getTime()).toBeGreaterThan(NOW.getTime());
    expect(fromMock('Tomorrow, 07:00', NOW).toISOString()).toBe('2026-10-28T07:00:00.000Z');
  });

  it('refuses text it does not understand', () => {
    expect(() => fromMock('next blue moon', NOW)).toThrow(/Cannot read sample date/);
  });
});

describe('csv', () => {
  it('quotes cells that need it', () => {
    expect(csvCell('plain')).toBe('plain');
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('two\nlines')).toBe('"two\nlines"');
    expect(csvCell(null)).toBe('');
    expect(csvCell(new Date('2026-01-02T03:04:05Z'))).toBe('2026-01-02T03:04:05.000Z');
  });

  it('defuses spreadsheet formulas in text, but leaves real negative numbers alone', () => {
    expect(csvCell('=SUM(A1:A9)')).toBe("'=SUM(A1:A9)");
    expect(csvCell('+1 555 010')).toBe("'+1 555 010");
    expect(csvCell('@cmd')).toBe("'@cmd");
    expect(csvCell(-5000)).toBe('-5000');
  });

  it('writes a document with a header row and CRLF line endings', () => {
    const text = toCsv(
      [
        { a: 1, b: 'x' },
        { a: 2, b: 'y,z' },
      ],
      [
        { key: 'a', label: 'A' },
        { key: 'b', label: 'B' },
      ],
    );
    expect(text).toBe('A,B\r\n1,x\r\n2,"y,z"\r\n');
    expect(csvLine(['a', 1])).toBe('a,1');
  });
});

describe('statistics helpers', () => {
  useDatabase();

  it('measure counts and sums records inside time windows', async () => {
    const at = (days: number) => new Date(NOW.getTime() - days * DAY);
    await Car.insertMany(
      [
        [1, 100],
        [3, 200],
        [20, 300],
        [40, 400],
        [200, 500],
      ].map(([days, price]) => ({
        name: `Car ${days}`,
        brand: 'Test',
        year: 2024,
        price,
        mileage: 0,
        listedAt: at(days as number),
      })),
    );

    const count = await measure({ model: Car, dateField: 'listedAt' }, NOW);
    expect(count).toMatchObject({ total: 5, last30: 3, prev30: 1 });
    expect(count.weekly).toHaveLength(8);
    expect(count.weekly.at(-1)).toBe(2); // the two cars from the last 7 days

    const sum = await measure({ model: Car, dateField: 'listedAt', sumField: 'price' }, NOW);
    expect(sum).toMatchObject({ total: 1500, last30: 600, prev30: 400 });

    expect(
      statCard({ id: 'x', title: 'X', format: 'number', icon: 'car' }, count, 'period'),
    ).toMatchObject({
      value: 3,
      change: 200, // 3 vs 1
    });
    expect(
      statCard({ id: 'x', title: 'X', format: 'number', icon: 'car' }, count, 'total'),
    ).toMatchObject({
      value: 5,
      change: 150, // 3 added on top of the 2 that were there before
    });
  });

  it('ratio divides point by point and never divides by zero', async () => {
    const empty = await measure({ model: Order, dateField: 'orderedAt' }, NOW);
    expect(ratio(empty, empty).total).toBe(0);
    expect(
      ratio(
        { total: 1, last30: 1, prev30: 0, weekly: [1] },
        { total: 4, last30: 2, prev30: 0, weekly: [4] },
      ),
    ).toMatchObject({
      total: 25,
      last30: 50,
      prev30: 0,
    });
  });
});

describe('seeding', () => {
  useDatabase();

  it('creates the built-in roles once and keeps edits made to them', async () => {
    await seedRoles();
    await Role.updateOne({ name: 'Manager' }, { description: 'Edited by an admin' });
    await Role.updateOne({ name: SUPER_ADMIN }, { 'access.cars': 'none' });

    await seedRoles();
    expect(await Role.countDocuments()).toBe(5);
    expect((await Role.findOne({ name: 'Manager' }))?.description).toBe('Edited by an admin');
    expect((await Role.findOne({ name: SUPER_ADMIN }))?.access.cars).toBe('full'); // self-healing
  });

  it('creates an admin once, with a generated password when none is given', async () => {
    const roles = await seedRoles();
    const superAdmin = roles.get(SUPER_ADMIN);
    if (!superAdmin) throw new Error('missing role');

    const first = await seedAccount({ fullName: 'Owner', email: 'Owner@Example.com' }, superAdmin);
    expect(first).toMatchObject({ email: 'owner@example.com', created: true });
    expect(first.password).toMatch(/^(?=.*[A-Za-z])(?=.*\d).{16}$/);

    const second = await seedAccount(
      { fullName: 'Owner', email: 'owner@example.com', password: 'Different123' },
      superAdmin,
    );
    expect(second).toEqual({ email: 'owner@example.com', created: false });

    const stored = await Admin.findOne({ email: 'owner@example.com' }).select('+passwordHash');
    expect(stored?.passwordHash).toMatch(/^\$2[aby]\$/); // bcrypt, never the password itself
    expect(stored?.passwordHash).not.toContain(first.password ?? '');

    await expect(
      seedAccount({ fullName: 'Weak', email: 'weak@example.com', password: 'abc' }, superAdmin),
    ).rejects.toThrow(/too weak/);
  });

  it('loads the sample data once, links orders to real customers and cars, and skips on a re-run', async () => {
    const first = await seedSampleData({ now: NOW });
    expect(first).toMatchObject({
      cars: 12,
      users: 12,
      orders: 10,
      transactions: 12,
      pipeline: 10,
      tickets: 9,
    });

    const second = await seedSampleData({ now: NOW });
    expect(Object.values(second).every((value) => value === 'skipped')).toBe(true);
    expect(await Car.countDocuments()).toBe(12);

    const order = await Order.findOne({ number: '#ORD-2041' });
    expect(order?.customerName).toBe('Arjun Mehta');
    expect(order?.carLabel).toBe('Rolls-Royce Ghost Series II');
    expect(await User.exists({ _id: order?.customerId })).toBeTruthy();
    expect(await Car.exists({ _id: order?.carId })).toBeTruthy();
    expect(order?.orderedAt.toISOString().slice(0, 10)).toBe('2026-10-27');
  });

  it('can wipe and reload the sample data, and add reproducible bulk data', async () => {
    await seedSampleData({ fresh: true, now: NOW });
    expect(await Car.countDocuments()).toBe(12);

    const bulk = await seedSampleData({ volume: 40, now: NOW });
    expect(bulk).toMatchObject({ bulkUsers: 40, bulkOrders: 32, bulkTransactions: 48 });
    expect(await User.countDocuments()).toBe(52);

    // Bulk records are spread over the past year, and never in the future.
    const newest = await User.findOne().sort({ createdAt: -1 });
    const oldest = await User.findOne().sort({ createdAt: 1 });
    expect(newest?.createdAt?.getTime()).toBeLessThanOrEqual(NOW.getTime());
    expect(NOW.getTime() - (oldest?.createdAt?.getTime() ?? 0)).toBeGreaterThan(90 * DAY);

    // Running the generator again adds people without colliding on e-mail addresses.
    await seedSampleData({ volume: 10, now: NOW });
    expect(await User.countDocuments()).toBe(62);
  });
});
