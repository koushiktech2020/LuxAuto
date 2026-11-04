import { beforeAll, describe, expect, it } from 'vitest';
import { seedSampleData } from '../src/seed/sample';
import { ADMIN_EMAIL, PASSWORD, V1, api, as, login, seedTeam, useDatabase } from './helpers';

useDatabase();

let token: string;
const auth = () => as(token);

beforeAll(async () => {
  await seedTeam();
  await seedSampleData({ volume: 60 });
  token = await login(ADMIN_EMAIL);
});

describe('statistics cards', () => {
  it.each([
    ['cars', 4],
    ['orders', 4],
    ['users', 4],
    ['transactions', 4],
    ['content', 4],
    ['crm', 4],
    ['reports', 4],
    ['support/tickets', 4],
    ['roles', 4],
  ])('%s/stats returns well-formed cards', async (path, count) => {
    const response = await api().get(`${V1}/${path}/stats`).set(auth()).expect(200);
    const cards = response.body.data as Record<string, unknown>[];

    expect(cards).toHaveLength(count);
    for (const card of cards) {
      expect(card).toMatchObject({
        id: expect.any(String),
        title: expect.any(String),
        value: expect.any(Number),
        change: expect.any(Number),
        icon: expect.any(String),
      });
      expect(['number', 'currency', 'percent']).toContain(card['format']);
      expect(card['trend']).toHaveLength(8);
      expect(Number.isFinite(card['value'])).toBe(true);
    }
  });

  it('give the success rate as a percentage between 0 and 100', async () => {
    const response = await api().get(`${V1}/transactions/stats`).set(auth()).expect(200);
    const rate = response.body.data.find((card: { id: string }) => card.id === 'success');
    expect(rate.value).toBeGreaterThan(0);
    expect(rate.value).toBeLessThanOrEqual(100);
  });
});

describe('dashboard', () => {
  it('returns every chart in one call', async () => {
    const response = await api().get(`${V1}/dashboard?period=weekly`).set(auth()).expect(200);
    const { stats, monthlySales, userGrowth, topBrands } = response.body.data;

    expect(stats.map((card: { id: string }) => card.id)).toEqual([
      'cars',
      'users',
      'transactions',
      'revenue',
    ]);
    expect(monthlySales.points).toHaveLength(12);
    expect(monthlySales.points[0]).toMatchObject({ month: 'Jan' });
    expect(userGrowth.period).toBe('weekly');
    expect(userGrowth.points).toHaveLength(7);
    expect(topBrands.length).toBeGreaterThan(0);
    expect(topBrands.length).toBeLessThanOrEqual(5);
    expect(topBrands[0]).toMatchObject({
      name: expect.any(String),
      color: expect.stringMatching(/^#/),
    });
  });

  it('draws user growth as a running total that never goes down', async () => {
    for (const [period, points] of [
      ['weekly', 7],
      ['monthly', 10],
      ['yearly', 12],
    ] as const) {
      const response = await api()
        .get(`${V1}/dashboard/user-growth?period=${period}`)
        .set(auth())
        .expect(200);
      const growth = response.body.data.points as {
        total: number;
        signups: number;
        lastYear: number;
      }[];

      expect(growth).toHaveLength(points);
      growth.forEach((point, i) => {
        expect(point.signups).toBeGreaterThanOrEqual(0);
        expect(point.lastYear).toBeLessThanOrEqual(point.total);
        if (i > 0) {
          expect(point.total).toBeGreaterThanOrEqual(growth[i - 1]?.total ?? 0);
        }
      });
    }
  });

  it('sign-ups add up to the change in the total over the period', async () => {
    const response = await api()
      .get(`${V1}/dashboard/user-growth?period=yearly`)
      .set(auth())
      .expect(200);
    const growth = response.body.data.points as { total: number; signups: number }[];
    for (let i = 1; i < growth.length; i++) {
      expect(growth[i]?.total).toBe((growth[i - 1]?.total ?? 0) + (growth[i]?.signups ?? 0));
    }
  });

  it('validates its query', async () => {
    await api().get(`${V1}/dashboard/user-growth?period=hourly`).set(auth()).expect(422);
    await api().get(`${V1}/dashboard/sales?year=abc`).set(auth()).expect(422);
  });
});

describe('reports', () => {
  it('downloads a real CSV built from the data and records the run', async () => {
    const reports = (await api().get(`${V1}/reports`).set(auth()).expect(200)).body.data;
    const inventory = reports.find((report: { key: string }) => report.key === 'inventory');
    const before = (await api().get(`${V1}/reports/stats`).set(auth())).body.data[0]
      .value as number;

    const file = await api().get(`${V1}/reports/${inventory.id}/download`).set(auth()).expect(200);
    expect(file.headers['content-type']).toMatch(/text\/csv/);
    expect(file.headers['content-disposition']).toMatch(
      /^attachment; filename="?inventory-report-\d{4}-\d{2}-\d{2}\.csv"?$/,
    );

    const lines = file.text.replace(/^﻿/, '').trim().split('\r\n');
    expect(lines[0]).toBe('Brand,Car,Year,Price,Mileage (km),Status,Listed');
    expect(lines).toHaveLength(13); // header + the 12 sample cars
    expect(file.text).not.toMatch(/_id|[a-f0-9]{24}/); // database ids stay out of files

    const after = (await api().get(`${V1}/reports/stats`).set(auth())).body.data[0].value as number;
    expect(after).toBe(before + 1);
  });

  it('is honest about formats that are not built yet', async () => {
    const reports = (await api().get(`${V1}/reports`).set(auth())).body.data;
    const sales = reports.find((report: { key: string }) => report.key === 'sales');
    const inventory = reports.find((report: { key: string }) => report.key === 'inventory');

    const pdf = await api()
      .get(`${V1}/reports/${sales.id}/download?format=PDF`)
      .set(auth())
      .expect(501);
    expect(pdf.body.error.code).toBe('NOT_IMPLEMENTED');
    // A format the report never offered is a plain bad request.
    await api().get(`${V1}/reports/${inventory.id}/download?format=PDF`).set(auth()).expect(400);
    await api().get(`${V1}/reports/${sales.id}/download?format=DOCX`).set(auth()).expect(422);
  });

  it('manages schedules and picks a sensible first run', async () => {
    const created = await api()
      .post(`${V1}/reports/schedules`)
      .set(auth())
      .send({ name: 'Weekly leads', frequency: 'Weekly', recipients: 'Sales team' })
      .expect(201);
    expect(new Date(created.body.data.nextRunAt).getTime()).toBeGreaterThan(Date.now());
    expect(created.body.data.status).toBe('Active');

    const paused = await api()
      .patch(`${V1}/reports/schedules/${created.body.data.id}`)
      .set(auth())
      .send({ status: 'Paused' })
      .expect(200);
    expect(paused.body.data.status).toBe('Paused');

    const list = await api().get(`${V1}/reports/schedules?status=Paused`).set(auth()).expect(200);
    expect(list.body.data.map((schedule: { id: string }) => schedule.id)).toContain(
      created.body.data.id,
    );

    await api().delete(`${V1}/reports/schedules/${created.body.data.id}`).set(auth()).expect(200);
  });
});

describe('support tickets', () => {
  it('numbers tickets, tracks when they were resolved and escalates high priority ones', async () => {
    const created = await api()
      .post(`${V1}/support/tickets`)
      .set(auth())
      .send({ subject: 'Payment stuck', requester: 'Sara Khan', priority: 'High' })
      .expect(201);
    expect(created.body.data.number).toMatch(/^#T-\d+$/);
    expect(created.body.data.resolvedAt).toBeUndefined();

    const resolved = await api()
      .patch(`${V1}/support/tickets/${created.body.data.id}`)
      .set(auth())
      .send({ status: 'Resolved' })
      .expect(200);
    expect(resolved.body.data.resolvedAt).toBeTruthy();

    const reopened = await api()
      .patch(`${V1}/support/tickets/${created.body.data.id}`)
      .set(auth())
      .send({ status: 'Open' })
      .expect(200);
    expect(reopened.body.data.resolvedAt).toBeUndefined();

    const notifications = await api().get(`${V1}/notifications`).set(auth());
    expect(
      notifications.body.data.some((n: { title: string }) => n.title === 'Ticket escalated'),
    ).toBe(true);
  });

  it('lists the contact channels', async () => {
    const response = await api().get(`${V1}/support/channels`).set(auth()).expect(200);
    expect(response.body.data.map((channel: { label: string }) => channel.label)).toEqual([
      'Live chat',
      'Email',
      'Phone',
    ]);
  });
});

describe('roles and team', () => {
  it('lists roles with their member counts and the permission matrix rows', async () => {
    const response = await api().get(`${V1}/roles`).set(auth()).expect(200);

    expect(response.body.meta.modules).toHaveLength(10);
    const manager = response.body.data.find((role: { name: string }) => role.name === 'Manager');
    expect(manager.members).toBe(1);
    expect(manager.access).toMatchObject({ cars: 'full', settings: 'none' });
    expect(Object.keys(manager.access)).toHaveLength(10);
  });

  it('creates a role, filling unspecified modules with "none"', async () => {
    const created = await api()
      .post(`${V1}/roles`)
      .set(auth())
      .send({ name: 'Auditor', access: { reports: 'view', transactions: 'view' } })
      .expect(201);

    expect(created.body.data).toMatchObject({ name: 'Auditor', members: 0, locked: false });
    expect(created.body.data.access).toMatchObject({
      reports: 'view',
      cars: 'none',
      settings: 'none',
    });

    await api().post(`${V1}/roles`).set(auth()).send({ name: 'auditor' }).expect(409); // names ignore case
    await api()
      .post(`${V1}/roles`)
      .set(auth())
      .send({ name: 'Bad', access: { nonsense: 'full' } })
      .expect(422);
  });

  it('protects Super Admin and roles that still have members', async () => {
    const roles = (await api().get(`${V1}/roles`).set(auth())).body.data;
    const superAdmin = roles.find((role: { name: string }) => role.name === 'Super Admin');
    const support = roles.find((role: { name: string }) => role.name === 'Support Agent');

    await api()
      .patch(`${V1}/roles/${superAdmin.id}`)
      .set(auth())
      .send({ access: { cars: 'none' } })
      .expect(403);
    await api().delete(`${V1}/roles/${superAdmin.id}`).set(auth()).expect(403);

    const inUse = await api().delete(`${V1}/roles/${support.id}`).set(auth()).expect(409);
    expect(inUse.body.message).toMatch(/1 team member holds/);
  });

  it('creates team members who can sign in, and never returns their password', async () => {
    const roles = (await api().get(`${V1}/roles`).set(auth())).body.data;
    const manager = roles.find((role: { name: string }) => role.name === 'Manager');

    const created = await api()
      .post(`${V1}/team`)
      .set(auth())
      .send({
        fullName: 'New Person',
        email: 'New.Person@luxauto.example',
        roleId: manager.id,
        password: 'Sup3rSecret99',
      })
      .expect(201);

    expect(created.body.data).toMatchObject({
      email: 'new.person@luxauto.example',
      role: { name: 'Manager' },
      status: 'active',
    });
    expect(JSON.stringify(created.body)).not.toMatch(/password|_id/i);
    await login('new.person@luxauto.example', 'Sup3rSecret99');

    await api()
      .post(`${V1}/team`)
      .set(auth())
      .send({
        fullName: 'Dup',
        email: 'new.person@luxauto.example',
        roleId: manager.id,
        password: 'Sup3rSecret99',
      })
      .expect(409);
    await api()
      .post(`${V1}/team`)
      .set(auth())
      .send({
        fullName: 'Weak',
        email: 'weak@luxauto.example',
        roleId: manager.id,
        password: 'abc',
      })
      .expect(422);
  });

  it('keeps at least one active Super Admin and stops people locking themselves out', async () => {
    const team = (await api().get(`${V1}/team`).set(auth())).body.data;
    const me = team.find((member: { email: string }) => member.email === ADMIN_EMAIL);

    await api().patch(`${V1}/team/${me.id}`).set(auth()).send({ status: 'disabled' }).expect(409);
    await api().delete(`${V1}/team/${me.id}`).set(auth()).expect(409);

    const roles = (await api().get(`${V1}/roles`).set(auth())).body.data;
    const manager = roles.find((role: { name: string }) => role.name === 'Manager');
    const demote = await api()
      .patch(`${V1}/team/${me.id}`)
      .set(auth())
      .send({ roleId: manager.id })
      .expect(409);
    expect(demote.body.message).toMatch(/Super Admin/);
  });

  it('signs a disabled member out immediately', async () => {
    const memberToken = await login('editor@luxauto.example');
    await api().get(`${V1}/auth/me`).set(as(memberToken)).expect(200);

    const team = (await api().get(`${V1}/team`).set(auth())).body.data;
    const editor = team.find(
      (member: { email: string }) => member.email === 'editor@luxauto.example',
    );
    await api()
      .patch(`${V1}/team/${editor.id}`)
      .set(auth())
      .send({ status: 'disabled' })
      .expect(200);

    await api().get(`${V1}/auth/me`).set(as(memberToken)).expect(401);
    await api()
      .post(`${V1}/auth/login`)
      .send({ email: 'editor@luxauto.example', password: PASSWORD })
      .expect(403);
  });
});

describe('settings', () => {
  it('returns the profile, business and preference sections together', async () => {
    const response = await api().get(`${V1}/settings`).set(auth()).expect(200);
    expect(response.body.data).toMatchObject({
      profile: { email: ADMIN_EMAIL },
      business: { businessName: 'LuxAuto Motors', currency: 'USD' },
      notifications: { orders: true, signups: false },
      security: { twoFactorEnabled: false },
    });
  });

  it('saves only the sections that were sent', async () => {
    const response = await api()
      .patch(`${V1}/settings`)
      .set(auth())
      .send({
        profile: { phone: '+1 555 010 4242' },
        business: { currency: 'INR', timezone: 'Asia/Kolkata' },
        notifications: { signups: true },
      })
      .expect(200);

    expect(response.body.data.profile.phone).toBe('+1 555 010 4242');
    expect(response.body.data.business).toMatchObject({
      currency: 'INR',
      timezone: 'Asia/Kolkata',
      businessName: 'LuxAuto Motors',
    });
    expect(response.body.data.notifications).toMatchObject({ signups: true, orders: true });
  });

  it('rejects bad values, and business changes from people without Settings access', async () => {
    await api().patch(`${V1}/settings`).set(auth()).send({}).expect(422);
    await api()
      .patch(`${V1}/settings`)
      .set(auth())
      .send({ business: { currency: 'XXX' } })
      .expect(422);
    await api()
      .patch(`${V1}/settings`)
      .set(auth())
      .send({ business: { timezone: 'Mars/Base' } })
      .expect(422);

    const manager = await login('manager@luxauto.example');
    await api()
      .patch(`${V1}/settings`)
      .set(as(manager))
      .send({ business: { currency: 'EUR' } })
      .expect(403);
    await api()
      .patch(`${V1}/settings`)
      .set(as(manager))
      .send({ profile: { fullName: 'Maya F.' } })
      .expect(200);
  });

  it('applies notification preferences to what the admin sees', async () => {
    const manager = await login('manager@luxauto.example');
    const titles = async () =>
      (await api().get(`${V1}/notifications?limit=50`).set(as(manager))).body.data.map(
        (n: { title: string }) => n.title,
      ) as string[];

    // By default orders are on and sign-ups are off.
    const before = await titles();
    expect(before.some((title) => title.startsWith('New order'))).toBe(true);
    expect(before).not.toContain('New user registered');

    await api()
      .patch(`${V1}/settings`)
      .set(as(manager))
      .send({ notifications: { orders: false, signups: true } })
      .expect(200);
    const after = await titles();
    expect(after.some((title) => title.startsWith('New order'))).toBe(false);
    expect(after).toContain('New user registered');
  });
});

describe('search', () => {
  it('needs at least two characters', async () => {
    await api().get(`${V1}/search?q=a`).set(auth()).expect(422);
    await api().get(`${V1}/search`).set(auth()).expect(422);
  });

  it('finds records across modules, at most three per kind', async () => {
    const response = await api().get(`${V1}/search?q=khan`).set(auth()).expect(200);
    const kinds = response.body.data.map((hit: { kind: string }) => hit.kind);

    expect(kinds).toEqual(expect.arrayContaining(['User', 'Order']));
    for (const kind of new Set(kinds)) {
      expect(kinds.filter((k: string) => k === kind).length).toBeLessThanOrEqual(3);
    }
    expect(response.body.data[0]).toEqual({
      kind: expect.any(String),
      id: expect.stringMatching(/^[a-f0-9]{24}$/),
      title: expect.any(String),
      subtitle: expect.any(String),
      query: expect.any(String),
    });
  });
});

describe('content', () => {
  it('lists with filters, and summarises the mix of content types', async () => {
    const drafts = await api().get(`${V1}/content?status=Draft`).set(auth()).expect(200);
    expect(drafts.body.data.every((item: { status: string }) => item.status === 'Draft')).toBe(
      true,
    );

    const insights = await api().get(`${V1}/content/insights`).set(auth()).expect(200);
    expect(insights.body.data.byType[0]).toMatchObject({
      label: expect.any(String),
      value: expect.any(Number),
      caption: expect.stringMatching(/items?$/),
    });
  });

  it('bumps the "updated" time on every change', async () => {
    const created = await api()
      .post(`${V1}/content`)
      .set(auth())
      .send({ title: 'Promo', type: 'Banner', author: 'Priya' })
      .expect(201);
    await new Promise((resolve) => setTimeout(resolve, 15));
    const updated = await api()
      .patch(`${V1}/content/${created.body.data.id}`)
      .set(auth())
      .send({ status: 'Published' })
      .expect(200);

    expect(new Date(updated.body.data.updatedAt).getTime()).toBeGreaterThan(
      new Date(created.body.data.updatedAt).getTime(),
    );
    expect(updated.body.data.createdAt).toBe(created.body.data.createdAt);
  });
});

describe('error handling', () => {
  it('answers unknown routes and malformed JSON in the standard error shape', async () => {
    const missing = await api().get(`${V1}/nothing-here`).set(auth()).expect(404);
    expect(missing.body.error.code).toBe('NOT_FOUND');

    const broken = await api()
      .post(`${V1}/cars`)
      .set(auth())
      .set('Content-Type', 'application/json')
      .send('{"name":')
      .expect(400);
    expect(broken.body.error.code).toBe('BAD_REQUEST');
  });

  it('sets security headers and hides the framework', async () => {
    const response = await api().get('/health').expect(200);
    expect(response.headers['x-powered-by']).toBeUndefined();
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-request-id']).toBeTruthy();
  });
});
