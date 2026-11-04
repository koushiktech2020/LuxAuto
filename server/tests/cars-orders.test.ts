import { beforeAll, describe, expect, it } from 'vitest';
import { V1, api, as, login, seedTeam, ADMIN_EMAIL, useDatabase } from './helpers';

useDatabase();

let token: string;
const auth = () => as(token);

beforeAll(async () => {
  await seedTeam();
  token = await login(ADMIN_EMAIL);
});

const newCar = (overrides: Record<string, unknown> = {}) => ({
  name: '812 Superfast',
  brand: 'Ferrari',
  year: 2023,
  price: 340000,
  mileage: 900,
  ...overrides,
});

describe('cars', () => {
  it('never exposes _id or __v: clients get id', async () => {
    const created = await api().post(`${V1}/cars`).set(auth()).send(newCar()).expect(201);

    expect(created.body.data.id).toMatch(/^[a-f0-9]{24}$/);
    expect(created.body.data).toMatchObject({ name: '812 Superfast', status: 'Available' });
    expect(JSON.stringify(created.body)).not.toMatch(/"_id"|"__v"/);

    const fetched = await api().get(`${V1}/cars/${created.body.data.id}`).set(auth()).expect(200);
    expect(fetched.body.data.id).toBe(created.body.data.id);
    expect(JSON.stringify(fetched.body)).not.toMatch(/"_id"|"__v"/);
  });

  it('lists with paging, search, filter and sort', async () => {
    for (const [name, brand, price, status] of [
      ['Roma', 'Ferrari', 250000, 'Sold'],
      ['Purosangue', 'Ferrari', 400000, 'Available'],
      ['Cullinan', 'Rolls-Royce', 410000, 'Reserved'],
    ] as const) {
      await api()
        .post(`${V1}/cars`)
        .set(auth())
        .send(newCar({ name, brand, price, status }))
        .expect(201);
    }

    const page = await api()
      .get(`${V1}/cars?limit=2&sort=price&order=desc`)
      .set(auth())
      .expect(200);
    expect(page.body.data).toHaveLength(2);
    expect(page.body.data[0].price).toBeGreaterThanOrEqual(page.body.data[1].price);
    expect(page.body.meta).toMatchObject({ page: 1, limit: 2 });
    expect(page.body.meta.total).toBeGreaterThanOrEqual(4);

    const search = await api().get(`${V1}/cars?q=cullinan`).set(auth()).expect(200);
    expect(search.body.data.map((car: { name: string }) => car.name)).toEqual(['Cullinan']);

    const filtered = await api()
      .get(`${V1}/cars?status=Sold&brand=Ferrari`)
      .set(auth())
      .expect(200);
    expect(filtered.body.data).toHaveLength(1);
    expect(filtered.body.data[0].name).toBe('Roma');

    // Empty filters ("?status=") from a cleared dropdown mean "no filter", not an error.
    await api().get(`${V1}/cars?status=&brand=`).set(auth()).expect(200);
  });

  it('treats search text literally, so regex characters cannot break or probe the query', async () => {
    const response = await api()
      .get(`${V1}/cars?q=${encodeURIComponent('(.*')}`)
      .set(auth())
      .expect(200);
    expect(response.body.data).toEqual([]);
  });

  it('rejects bad input with a 422 listing every problem', async () => {
    const response = await api()
      .post(`${V1}/cars`)
      .set(auth())
      .send({ name: '', brand: 'Ferrari', year: 'recent', price: -5, mileage: 1.5, extra: true })
      .expect(422);

    const paths = response.body.error.details.map((detail: { path: string }) => detail.path);
    expect(paths).toEqual(
      expect.arrayContaining(['body.name', 'body.year', 'body.price', 'body.mileage', 'body']),
    );
  });

  it('blocks mass assignment and query-operator injection', async () => {
    await api()
      .post(`${V1}/cars`)
      .set(auth())
      .send(newCar({ _id: '000000000000000000000001' }))
      .expect(422);
    await api()
      .post(`${V1}/cars`)
      .set(auth())
      .send(newCar({ id: 'x', createdAt: '2000-01-01' }))
      .expect(422);

    // Query operators in the URL are not understood at all (Express reads "status[$ne]" as a
    // plain key), so they cannot widen or change what the filter matches.
    const plain = await api().get(`${V1}/cars?limit=100`).set(auth()).expect(200);
    const injected = await api()
      .get(`${V1}/cars?limit=100&status[$ne]=Sold&brand[$regex]=.`)
      .set(auth())
      .expect(200);
    expect(injected.body.meta.total).toBe(plain.body.meta.total);
    // A filter value that is not one of the allowed words is refused.
    await api().get(`${V1}/cars?status=Sold%27%20OR%201=1`).set(auth()).expect(422);
  });

  it('updates part of a car, and refuses empty or malformed updates', async () => {
    const { body } = await api()
      .post(`${V1}/cars`)
      .set(auth())
      .send(newCar({ name: 'F8' }))
      .expect(201);
    const url = `${V1}/cars/${body.data.id}`;

    const updated = await api()
      .patch(url)
      .set(auth())
      .send({ status: 'Reserved', price: 1 })
      .expect(200);
    expect(updated.body.data).toMatchObject({ status: 'Reserved', price: 1, name: 'F8' });

    await api().patch(url).set(auth()).send({}).expect(422);
    await api().patch(url).set(auth()).send({ status: 'Gone' }).expect(422);
  });

  it('answers 404 for a missing car and 422 for an id that is not an id', async () => {
    await api().get(`${V1}/cars/ffffffffffffffffffffffff`).set(auth()).expect(404);
    await api().get(`${V1}/cars/not-an-id`).set(auth()).expect(422);
    await api().delete(`${V1}/cars/ffffffffffffffffffffffff`).set(auth()).expect(404);
  });

  it('deletes a car', async () => {
    const { body } = await api()
      .post(`${V1}/cars`)
      .set(auth())
      .send(newCar({ name: 'Temp' }))
      .expect(201);
    await api().delete(`${V1}/cars/${body.data.id}`).set(auth()).expect(200);
    await api().get(`${V1}/cars/${body.data.id}`).set(auth()).expect(404);
  });

  it('reports statistics computed from the data', async () => {
    const response = await api().get(`${V1}/cars/stats`).set(auth()).expect(200);
    const [listed, available] = response.body.data;

    expect(listed).toMatchObject({
      id: 'listed',
      title: 'Total Listed',
      format: 'number',
      icon: 'car',
    });
    const total = await api().get(`${V1}/cars?limit=100`).set(auth());
    expect(listed.value).toBe(total.body.meta.total);
    expect(available.value).toBeLessThanOrEqual(listed.value);
    expect(listed.trend).toHaveLength(8);
    expect(typeof listed.change).toBe('number');
  });
});

describe('orders', () => {
  let customerId: string;
  let carId: string;

  beforeAll(async () => {
    customerId = (
      await api()
        .post(`${V1}/users`)
        .set(auth())
        .send({ name: 'Arjun Mehta', email: 'arjun@mail.example' })
        .expect(201)
    ).body.data.id;
    carId = (
      await api()
        .post(`${V1}/cars`)
        .set(auth())
        .send(newCar({ name: 'Ghost', brand: 'Rolls-Royce', price: 389000 }))
        .expect(201)
    ).body.data.id;
  });

  it('numbers orders in sequence and fills the amount from the car', async () => {
    const first = await api()
      .post(`${V1}/orders`)
      .set(auth())
      .send({ customerId, carId })
      .expect(201);
    const second = await api()
      .post(`${V1}/orders`)
      .set(auth())
      .send({ customerId, carId, amount: 350000 })
      .expect(201);

    expect(first.body.data.number).toMatch(/^#ORD-\d+$/);
    const next = (order: { number: string }) => Number(order.number.replace('#ORD-', ''));
    expect(next(second.body.data)).toBe(next(first.body.data) + 1);

    expect(first.body.data).toMatchObject({
      amount: 389000,
      customerName: 'Arjun Mehta',
      carLabel: 'Rolls-Royce Ghost',
      carBrand: 'Rolls-Royce',
      customerId,
      carId,
      status: 'Pending',
      payment: 'Full payment',
    });
    expect(second.body.data.amount).toBe(350000);
    // The database id stays the id; the business number is a separate field.
    expect(first.body.data.id).not.toBe(first.body.data.number);
  });

  it('keeps the names as they were when the order was placed', async () => {
    const order = (
      await api().post(`${V1}/orders`).set(auth()).send({ customerId, carId }).expect(201)
    ).body.data;

    await api()
      .patch(`${V1}/cars/${carId}`)
      .set(auth())
      .send({ name: 'Ghost Series III' })
      .expect(200);
    const fetched = await api().get(`${V1}/orders/${order.id}`).set(auth()).expect(200);
    expect(fetched.body.data.carLabel).toBe('Rolls-Royce Ghost');

    await api().patch(`${V1}/cars/${carId}`).set(auth()).send({ name: 'Ghost' }).expect(200);
  });

  it('rejects unknown customers and cars as validation errors', async () => {
    const response = await api()
      .post(`${V1}/orders`)
      .set(auth())
      .send({ customerId: 'ffffffffffffffffffffffff', carId })
      .expect(422);
    expect(response.body.error.details).toEqual([
      { path: 'body.customerId', message: 'Customer not found' },
    ]);
  });

  it('updates status and re-snapshots when the car changes', async () => {
    const otherCar = (
      await api()
        .post(`${V1}/cars`)
        .set(auth())
        .send(newCar({ name: 'Taycan', brand: 'Porsche' }))
        .expect(201)
    ).body.data.id;
    const order = (
      await api().post(`${V1}/orders`).set(auth()).send({ customerId, carId }).expect(201)
    ).body.data;

    const updated = await api()
      .patch(`${V1}/orders/${order.id}`)
      .set(auth())
      .send({ status: 'Delivered', carId: otherCar })
      .expect(200);
    expect(updated.body.data).toMatchObject({
      status: 'Delivered',
      carLabel: 'Porsche Taycan',
      carId: otherCar,
    });
  });

  it('filters, searches and reports statistics and insights', async () => {
    const delivered = await api().get(`${V1}/orders?status=Delivered`).set(auth()).expect(200);
    expect(
      delivered.body.data.every((order: { status: string }) => order.status === 'Delivered'),
    ).toBe(true);

    const byName = await api().get(`${V1}/orders?q=arjun`).set(auth()).expect(200);
    expect(byName.body.data.length).toBeGreaterThan(0);

    const stats = await api().get(`${V1}/orders/stats`).set(auth()).expect(200);
    expect(stats.body.data.map((card: { id: string }) => card.id)).toEqual([
      'orders',
      'revenue',
      'aov',
      'pending',
    ]);

    const insights = await api().get(`${V1}/orders/insights`).set(auth()).expect(200);
    const channelTotal = insights.body.data.salesByChannel.reduce(
      (sum: number, row: { value: number }) => sum + row.value,
      0,
    );
    expect(channelTotal).toBeGreaterThanOrEqual(99); // rounded percentages of the same whole
    expect(channelTotal).toBeLessThanOrEqual(101);
  });

  it('tells the team about a new order', async () => {
    const list = await api().get(`${V1}/notifications`).set(auth()).expect(200);
    expect(
      list.body.data.some((n: { title: string }) => n.title.startsWith('New order #ORD-')),
    ).toBe(true);
    expect(list.body.meta.unread).toBeGreaterThan(0);
    expect(JSON.stringify(list.body)).not.toMatch(/"_id"|"readBy"/);

    await api().post(`${V1}/notifications/read-all`).set(auth()).expect(200);
    const after = await api().get(`${V1}/notifications`).set(auth()).expect(200);
    expect(after.body.meta.unread).toBe(0);
  });

  it('protects customers and cars that have orders from deletion', async () => {
    const car = await api().delete(`${V1}/cars/${carId}`).set(auth()).expect(409);
    expect(car.body.error.code).toBe('CONFLICT');
    await api().delete(`${V1}/users/${customerId}`).set(auth()).expect(409);
  });
});

describe('users', () => {
  it('keeps e-mail addresses unique, whatever their case', async () => {
    await api()
      .post(`${V1}/users`)
      .set(auth())
      .send({ name: 'Una', email: 'una@mail.example' })
      .expect(201);
    const duplicate = await api()
      .post(`${V1}/users`)
      .set(auth())
      .send({ name: 'Una Two', email: 'UNA@mail.example' })
      .expect(409);
    expect(duplicate.body.error.details).toEqual([{ path: 'email', message: 'Must be unique' }]);
  });
});

describe('transactions', () => {
  it('numbers them, and ties the sign of the amount to the type', async () => {
    const deposit = await api()
      .post(`${V1}/transactions`)
      .set(auth())
      .send({
        type: 'Deposit',
        party: 'Sara Khan',
        method: 'Card',
        amount: 84500,
        status: 'Completed',
      })
      .expect(201);
    expect(deposit.body.data.reference).toMatch(/^TXN-\d+$/);

    const wrongSign = await api()
      .post(`${V1}/transactions`)
      .set(auth())
      .send({ type: 'Refund', party: 'Sara Khan', method: 'Card', amount: 100 })
      .expect(422);
    expect(wrongSign.body.error.details[0].path).toBe('body.amount');

    await api()
      .post(`${V1}/transactions`)
      .set(auth())
      .send({ type: 'Refund', party: 'Sara Khan', method: 'Card', amount: -100 })
      .expect(201);

    // The same rule holds on update, using the stored type.
    await api()
      .patch(`${V1}/transactions/${deposit.body.data.id}`)
      .set(auth())
      .send({ amount: -5 })
      .expect(422);
    await api()
      .patch(`${V1}/transactions/${deposit.body.data.id}`)
      .set(auth())
      .send({ amount: 5 })
      .expect(200);
  });
});
