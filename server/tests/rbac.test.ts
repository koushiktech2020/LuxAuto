import { beforeAll, describe, expect, it } from 'vitest';
import { seedSampleData } from '../src/seed/sample';
import { ROLE_EMAILS, V1, api, as, login, seedTeam, useDatabase } from './helpers';

useDatabase();

const tokens = {} as Record<keyof typeof ROLE_EMAILS, string>;

beforeAll(async () => {
  await seedTeam();
  await seedSampleData();
  for (const [name, email] of Object.entries(ROLE_EMAILS)) {
    tokens[name as keyof typeof ROLE_EMAILS] = await login(email);
  }
});

describe('authentication', () => {
  it.each([
    'cars',
    'orders',
    'users',
    'transactions',
    'content',
    'crm/board',
    'reports',
    'roles',
    'team',
    'dashboard',
    'notifications',
    'settings',
    'support/tickets',
  ])('GET /%s needs a token', async (path) => {
    await api().get(`${V1}/${path}`).expect(401);
  });

  it('leaves only health checks and sign-in open', async () => {
    await api().get('/health').expect(200);
    await api().get('/ready').expect(200);
    await api().get(`${V1}/nope`).expect(401); // unknown API routes are also behind the sign-in
  });
});

describe('module access follows the role matrix', () => {
  it('a Content Editor can use content but cannot even read cars', async () => {
    await api().get(`${V1}/content`).set(as(tokens.editor)).expect(200);
    await api()
      .post(`${V1}/content`)
      .set(as(tokens.editor))
      .send({ title: 'Spring promo', type: 'Banner', author: 'Neil' })
      .expect(201);

    const denied = await api().get(`${V1}/cars`).set(as(tokens.editor)).expect(403);
    expect(denied.body.error.code).toBe('FORBIDDEN');
    await api().get(`${V1}/orders`).set(as(tokens.editor)).expect(403);
  });

  it('view access reads but never writes', async () => {
    // Sales Executives have "view" on users.
    await api().get(`${V1}/users`).set(as(tokens.sales)).expect(200);
    await api()
      .post(`${V1}/users`)
      .set(as(tokens.sales))
      .send({ name: 'Test Person', email: 'test.person@mail.example' })
      .expect(403);

    // ...and "full" on orders.
    await api().get(`${V1}/orders`).set(as(tokens.sales)).expect(200);
  });

  it('only people with Settings access can see roles and the team', async () => {
    for (const role of ['manager', 'sales', 'support', 'editor'] as const) {
      await api().get(`${V1}/roles`).set(as(tokens[role])).expect(403);
      await api().get(`${V1}/team`).set(as(tokens[role])).expect(403);
    }
    await api().get(`${V1}/roles`).set(as(tokens.admin)).expect(200);
    await api().get(`${V1}/team`).set(as(tokens.admin)).expect(200);
  });

  it('support agents handle tickets', async () => {
    await api()
      .post(`${V1}/support/tickets`)
      .set(as(tokens.support))
      .send({ subject: 'Cannot log in', requester: 'Sara Khan' })
      .expect(201);
    await api()
      .post(`${V1}/support/tickets`)
      .set(as(tokens.editor))
      .send({ subject: 'x', requester: 'y' })
      .expect(403);
  });

  it('search only returns areas the caller may see', async () => {
    const seesAll = await api().get(`${V1}/search?q=ferrari`).set(as(tokens.admin)).expect(200);
    const kinds = new Set(seesAll.body.data.map((hit: { kind: string }) => hit.kind));
    expect(kinds).toContain('Car');

    const editor = await api().get(`${V1}/search?q=ferrari`).set(as(tokens.editor)).expect(200);
    expect(editor.body.data).toEqual([]);
  });

  it('role changes apply on the very next request, with the same token', async () => {
    await api().get(`${V1}/cars`).set(as(tokens.editor)).expect(403);

    const roles = await api().get(`${V1}/roles`).set(as(tokens.admin)).expect(200);
    const editorRole = roles.body.data.find(
      (role: { name: string }) => role.name === 'Content Editor',
    );
    await api()
      .patch(`${V1}/roles/${editorRole.id}`)
      .set(as(tokens.admin))
      .send({ access: { cars: 'view' } })
      .expect(200);

    await api().get(`${V1}/cars`).set(as(tokens.editor)).expect(200);
    await api().post(`${V1}/cars`).set(as(tokens.editor)).send({}).expect(403);
  });
});
