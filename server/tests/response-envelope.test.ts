import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { seedSampleData } from '../src/seed/sample';
import { ADMIN_EMAIL, PASSWORD, V1, api, as, login, seedTeam, useDatabase } from './helpers';

useDatabase();

let token: string;
const auth = () => as(token);

beforeAll(async () => {
  await seedTeam();
  await seedSampleData();
  token = await login(ADMIN_EMAIL);
});

/** The keys every response must have, in this order, whatever happened. */
const KEYS = ['success', 'statusCode', 'message', 'data', 'meta', 'error'];

function expectEnvelope(response: request.Response, statusCode: number) {
  const { body } = response;

  expect(Object.keys(body)).toEqual(KEYS);
  expect(response.status).toBe(statusCode);
  expect(body.statusCode).toBe(statusCode); // the body and the HTTP status always agree
  expect(body.success).toBe(statusCode >= 200 && statusCode < 300);
  expect(typeof body.message).toBe('string');
  expect(body.message.length).toBeGreaterThan(0);

  // meta is always an object that says which request this answers and when.
  expect(body.meta).toEqual(expect.objectContaining({ timestamp: expect.any(String) }));
  expect(new Date(body.meta.timestamp).toString()).not.toBe('Invalid Date');
  expect(body.meta.requestId).toBe(response.headers['x-request-id']);

  if (body.success) {
    expect(body.error).toBeNull();
  } else {
    expect(body.data).toBeNull();
    // Both keys are always there; `details` is null unless there is a list to give.
    expect(Object.keys(body.error)).toEqual(['code', 'details']);
    expect(typeof body.error.code).toBe('string');
  }
  return body;
}

describe('every response has the same shape', () => {
  it('a single resource', async () => {
    const created = await api()
      .post(`${V1}/cars`)
      .set(auth())
      .send({ name: 'Roma', brand: 'Ferrari', year: 2023, price: 250000, mileage: 100 })
      .expect(201);

    const body = expectEnvelope(created, 201);
    expect(body).toMatchObject({ success: true, message: 'Car created successfully', error: null });
    expect(body.data.id).toMatch(/^[a-f0-9]{24}$/);

    expectEnvelope(await api().get(`${V1}/cars/${body.data.id}`).set(auth()), 200);
  });

  it('a list puts its paging in meta, next to the request id and time', async () => {
    const response = await api().get(`${V1}/cars?limit=2`).set(auth()).expect(200);
    const body = expectEnvelope(response, 200);

    expect(body.message).toBe('Cars fetched successfully');
    expect(Array.isArray(body.data)).toBe(true);
    expect(body.meta).toMatchObject({
      page: 1,
      limit: 2,
      total: expect.any(Number),
      totalPages: expect.any(Number),
    });
  });

  it('a delete answers 200 with a message and data: null, not an empty 204', async () => {
    const car = await api()
      .post(`${V1}/cars`)
      .set(auth())
      .send({ name: 'Temp', brand: 'Test', year: 2020, price: 1, mileage: 1 });
    const response = await api().delete(`${V1}/cars/${car.body.data.id}`).set(auth()).expect(200);

    const body = expectEnvelope(response, 200);
    expect(body).toMatchObject({ data: null, message: 'Car deleted successfully' });
  });

  it('endpoints with extra information keep it in meta', async () => {
    const roles = expectEnvelope(await api().get(`${V1}/roles`).set(auth()), 200);
    expect(roles.meta.modules).toHaveLength(10);

    const notifications = expectEnvelope(await api().get(`${V1}/notifications`).set(auth()), 200);
    expect(typeof notifications.meta.unread).toBe('number');
  });

  it('sign-in, refresh and logout', async () => {
    const loginResponse = await api()
      .post(`${V1}/auth/login`)
      .send({ email: ADMIN_EMAIL, password: PASSWORD });
    const body = expectEnvelope(loginResponse, 200);
    expect(body.message).toBe('Signed in successfully');
    expect(body.data.accessToken).toBeTruthy();

    expectEnvelope(await api().get(`${V1}/auth/me`).set(as(body.data.accessToken)), 200);
    const loggedOut = await api().post(`${V1}/auth/logout`);
    expect(expectEnvelope(loggedOut, 200).data).toBeNull();
  });

  it('health checks too', async () => {
    const health = expectEnvelope(await api().get('/health'), 200);
    expect(health.data).toEqual({ status: 'ok' });
    expectEnvelope(await api().get('/ready'), 200);
  });
});

describe('failures use the same shape, with data: null and an error code', () => {
  it('validation: details lists each field', async () => {
    const response = await api().post(`${V1}/cars`).set(auth()).send({ name: '', year: 'x' });
    const body = expectEnvelope(response, 422);

    expect(body).toMatchObject({
      success: false,
      message: 'Request validation failed',
      data: null,
    });
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.details).toEqual(
      expect.arrayContaining([{ path: 'body.name', message: expect.any(String) }]),
    );
  });

  it.each([
    ['not signed in', () => api().get(`${V1}/cars`), 401, 'UNAUTHORIZED'],
    [
      'bad credentials',
      () => api().post(`${V1}/auth/login`).send({ email: ADMIN_EMAIL, password: 'nope-nope1' }),
      401,
      'INVALID_CREDENTIALS',
    ],
    ['unknown route', () => api().get(`${V1}/nothing-here`).set(auth()), 404, 'NOT_FOUND'],
    [
      'unknown record',
      () => api().get(`${V1}/cars/ffffffffffffffffffffffff`).set(auth()),
      404,
      'NOT_FOUND',
    ],
    [
      'broken json',
      () =>
        api().post(`${V1}/cars`).set(auth()).set('Content-Type', 'application/json').send('{"x":'),
      400,
      'BAD_REQUEST',
    ],
  ])('%s', async (_name, send, status, code) => {
    const body = expectEnvelope(await send(), status);
    expect(body.error.code).toBe(code);
    expect(body.error.details).toBeNull(); // the key is always there, empty when there is nothing to list
  });

  it('a conflict', async () => {
    await api()
      .post(`${V1}/users`)
      .set(auth())
      .send({ name: 'A', email: 'dup@mail.example' })
      .expect(201);
    const response = await api()
      .post(`${V1}/users`)
      .set(auth())
      .send({ name: 'B', email: 'dup@mail.example' });
    const body = expectEnvelope(response, 409);
    expect(body.error.code).toBe('CONFLICT');
  });

  it('a permission problem', async () => {
    const editor = await login('editor@luxauto.example');
    const body = expectEnvelope(await api().get(`${V1}/cars`).set(as(editor)), 403);
    expect(body.error.code).toBe('FORBIDDEN');
  });

  it('a file download that is refused still explains itself in JSON', async () => {
    const reports = (await api().get(`${V1}/reports`).set(auth())).body.data;
    const sales = reports.find((report: { key: string }) => report.key === 'sales');
    const body = expectEnvelope(
      await api().get(`${V1}/reports/${sales.id}/download?format=PDF`).set(auth()),
      501,
    );
    expect(body.error.code).toBe('NOT_IMPLEMENTED');
  });
});
