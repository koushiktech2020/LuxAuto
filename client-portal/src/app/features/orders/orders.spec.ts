import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '@app/app.routes';
import { authInterceptor } from '@app/core/auth/auth.interceptor';
import { AuthService } from '@app/core/auth/auth.service';
import { ToastService } from '@app/core/services/toast';
import { Orders } from '@app/features/orders/orders';
import { pagedBody, pause, settle, statsBody, verifyNoPending } from '@app/testing/api-fixtures';
import { errorBody, fullAccessAdmin, successBody } from '@app/testing/auth-fixtures';

const ORDERS_URL = '/api/v1/orders';
const STATS_URL = '/api/v1/orders/stats';
const INSIGHTS_URL = '/api/v1/orders/insights';
const USERS_URL = '/api/v1/users';
const CARS_URL = '/api/v1/cars';

const order = (over: Record<string, unknown> = {}) => ({
  id: 'order-1',
  number: '#ORD-2041',
  customerId: 'user-1',
  customerName: 'Arjun Mehta',
  carId: 'car-1',
  carLabel: 'Rolls-Royce Ghost Series II',
  carBrand: 'Rolls-Royce',
  amount: 389000,
  payment: 'Full payment',
  status: 'Processing',
  channel: 'Showroom',
  orderedAt: '2026-10-27T06:36:31.497Z',
  createdAt: '2026-10-27T06:36:31.497Z',
  updatedAt: '2026-10-27T06:36:31.497Z',
  ...over,
});

const insightsBody = () =>
  successBody({
    salesByChannel: [
      { label: 'Showroom', value: 60 },
      { label: 'Website', value: 40 },
    ],
    paymentMix: [{ label: 'Finance', value: 100 }],
  });

/** What the page's protected members look like to the tests. */
interface PageApi {
  openNew(): void;
  openEdit(order: object): void;
  saveOrder(draft: object): void;
  confirmDelete(): void;
  exportCsv(): void;
  deleting: { set(value: unknown): void };
  creating: { (): boolean };
  editing: { (): unknown };
  saving: { (): boolean };
  choices: { value(): { customers: { name: string }[]; cars: { label: string }[] } | undefined };
}

describe('Orders page', () => {
  let ctrl: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    TestBed.inject(AuthService).adopt({ accessToken: 't', admin: fullAccessAdmin() });
    ctrl = TestBed.inject(HttpTestingController);
  });

  afterEach(() => verifyNoPending(ctrl));

  const toasts = () => TestBed.inject(ToastService).messages();
  const listRequests = () => ctrl.match((r) => r.url === ORDERS_URL && r.method === 'GET');
  const params = (req: TestRequest) => req.request.params;
  const rows = (el: HTMLElement) => Array.from(el.querySelectorAll('tbody tr'));

  /** Answers the page's three start-up requests. */
  function answerStartup(orders: object[], total = orders.length) {
    ctrl.expectOne((r) => r.url === ORDERS_URL).flush(pagedBody(orders, total, 1, 6));
    ctrl.expectOne(STATS_URL).flush(statsBody());
    ctrl.expectOne(INSIGHTS_URL).flush(insightsBody());
  }

  /** Flushes whatever reload a change caused: the list, the summary and the breakdown. */
  function answerReload(orders: object[] = [order()]) {
    listRequests().forEach((r) => r.flush(pagedBody(orders, orders.length, 1, 6)));
    ctrl.expectOne(STATS_URL).flush(statsBody());
    ctrl.expectOne(INSIGHTS_URL).flush(insightsBody());
  }

  async function openPage(orders: object[] = [order()], total = orders.length) {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/orders-sales');
    await settle(harness);
    const page = harness.fixture.debugElement.query(By.directive(Orders))
      .componentInstance as PageApi;
    answerStartup(orders, total);
    await settle(harness);
    return { harness, page, el: harness.routeNativeElement as HTMLElement };
  }

  describe('loading', () => {
    it('shows the orders, the summary cards and both breakdowns from the API', async () => {
      const { el } = await openPage([order(), order({ id: 'order-2', number: '#ORD-2040' })]);

      expect(rows(el)).toHaveLength(2);
      const first = rows(el)[0]?.textContent;
      expect(first).toContain('#ORD-2041');
      expect(first).toContain('Arjun Mehta');
      expect(first).toContain('Rolls-Royce Ghost Series II');
      expect(first).toContain('$389,000');
      expect(first).toContain('27 Oct 2026');
      expect(el.querySelectorAll('app-stat-card')).toHaveLength(4);

      const bars = Array.from(el.querySelectorAll('app-progress-list li')).map(
        (li) => li.textContent ?? '',
      );
      expect(bars).toHaveLength(3);
      expect(bars[0]).toMatch(/Showrooms*60%/);
      expect(bars[1]).toMatch(/Websites*40%/);
      expect(bars[2]).toMatch(/Finances*100%/);
    });

    it('pages by six and does not fetch the customers and cars until the form is opened', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/orders-sales');
      await settle(harness);

      const [request] = listRequests();
      expect(params(request as TestRequest).get('limit')).toBe('6');
      expect(params(request as TestRequest).get('page')).toBe('1');
      ctrl.expectNone((r) => r.url === USERS_URL || r.url === CARS_URL);
      request?.flush(pagedBody([], 0, 1, 6));
      ctrl.expectOne(STATS_URL).flush(statsBody());
      ctrl.expectOne(INSIGHTS_URL).flush(insightsBody());
    });

    it('reports a failed load instead of failing silently', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/orders-sales');
      await settle(harness);

      listRequests()[0]?.flush(errorBody('INTERNAL_ERROR', 'Something went wrong', 500), {
        status: 500,
        statusText: 'Server Error',
      });
      ctrl.expectOne(STATS_URL).flush(statsBody());
      ctrl.expectOne(INSIGHTS_URL).flush(insightsBody());
      await settle(harness);

      expect(toasts().some((t) => t.type === 'error' && t.title === 'Orders')).toBe(true);
    });
  });

  describe('search and filter run on the server', () => {
    it('searches after a pause, and filters by status', async () => {
      const { harness, el } = await openPage();

      const box = el.querySelector('app-data-table input[type=search]') as HTMLInputElement;
      box.value = 'arjun';
      box.dispatchEvent(new Event('input'));
      await pause(350);
      await settle(harness);
      const [search] = listRequests();
      expect(params(search as TestRequest).get('q')).toBe('arjun');
      search?.flush(pagedBody([order()], 1, 1, 6));
      await settle(harness);

      const delivered = Array.from(el.querySelectorAll('app-segmented button')).find(
        (b) => b.textContent?.trim() === 'Delivered',
      ) as HTMLButtonElement;
      delivered.click();
      await settle(harness);
      const [filter] = listRequests();
      expect(params(filter as TestRequest).get('status')).toBe('Delivered');
      expect(params(filter as TestRequest).get('q')).toBe('arjun');
      filter?.flush(pagedBody([], 0, 1, 6));
    });
  });

  describe('Refresh', () => {
    const refreshButton = (el: HTMLElement) =>
      Array.from(el.querySelectorAll('app-page-toolbar button')).find((b) =>
        b.textContent?.includes('Refresh'),
      ) as HTMLButtonElement;

    it('starts over, and refreshes the cards and breakdowns as well as the table', async () => {
      const { harness, el } = await openPage();

      const box = el.querySelector('app-data-table input[type=search]') as HTMLInputElement;
      box.value = 'zzz';
      box.dispatchEvent(new Event('input'));
      await pause(350);
      await settle(harness);
      listRequests()[0]?.flush(pagedBody([], 0, 1, 6));
      await settle(harness);

      refreshButton(el).click();
      await settle(harness);

      const last = listRequests().at(-1) as TestRequest;
      expect(params(last).has('q')).toBe(false);
      expect(params(last).get('page')).toBe('1');
      expect(box.value).toBe('');
      ctrl.expectOne(STATS_URL).flush(statsBody());
      ctrl.expectOne(INSIGHTS_URL).flush(insightsBody());
      last.flush(pagedBody([order()], 1, 1, 6));
    });
  });

  describe('the order form', () => {
    const choicesFlush = () => {
      ctrl
        .expectOne((r) => r.url === USERS_URL && r.params.get('limit') === '100')
        .flush(
          pagedBody(
            [
              {
                id: 'user-1',
                name: 'Arjun Mehta',
                email: 'arjun@mail.example',
                role: 'Buyer',
                status: 'Active',
              },
              {
                id: 'user-2',
                name: 'Sara Khan',
                email: 'sara@mail.example',
                role: 'Buyer',
                status: 'Active',
              },
            ],
            2,
            1,
            100,
          ),
        );
      ctrl
        .expectOne((r) => r.url === CARS_URL && r.params.get('limit') === '100')
        .flush(
          pagedBody(
            [
              {
                id: 'car-1',
                brand: 'Rolls-Royce',
                name: 'Ghost',
                price: 389000,
                status: 'Available',
              },
              { id: 'car-2', brand: 'Ferrari', name: 'Roma', price: 258000, status: 'Sold' },
              {
                id: 'car-3',
                brand: 'Bentley',
                name: 'Bentayga',
                price: 246000,
                status: 'Reserved',
              },
              {
                id: 'car-4',
                brand: 'Porsche',
                name: 'Taycan',
                price: 231000,
                status: 'In Service',
              },
            ],
            4,
            1,
            100,
          ),
        );
    };

    it('loads the customers and the sellable cars when it is opened, and only those', async () => {
      const { harness, page } = await openPage();

      page.openNew();
      await settle(harness);
      choicesFlush();
      await settle(harness);

      const choices = page.choices.value();
      expect(page.creating()).toBe(true);
      expect(choices?.customers.map((c) => c.name)).toEqual(['Arjun Mehta', 'Sara Khan']);
      // A sold car and one in the workshop cannot be put on a new order.
      expect(choices?.cars.map((c) => c.label)).toEqual(['Rolls-Royce Ghost', 'Bentley Bentayga']);
    });

    it('creates an order: sends the draft, confirms, closes, and reloads the page', async () => {
      const { harness, page } = await openPage();
      page.openNew();
      await settle(harness);
      choicesFlush();

      const draft = {
        customerId: 'user-1',
        carId: 'car-1',
        amount: 389000,
        payment: 'Finance',
        status: 'Pending',
        channel: 'Website',
      };
      page.saveOrder(draft);
      expect(page.saving()).toBe(true);

      const post = ctrl.expectOne((r) => r.url === ORDERS_URL && r.method === 'POST');
      expect(post.request.body).toEqual(draft); // ids, not names; no order number
      post.flush(
        successBody(
          order({ id: 'new', number: '#ORD-2042', ...draft }),
          'Order created successfully',
        ),
        {
          status: 201,
          statusText: 'Created',
        },
      );
      await settle(harness);

      expect(page.saving()).toBe(false);
      expect(page.creating()).toBe(false);
      expect(
        toasts().some((t) => t.title === 'Order created' && t.text.includes('#ORD-2042')),
      ).toBe(true);
      answerReload();
    });

    it('sends only what was changed when an order is edited', async () => {
      const { harness, page } = await openPage();
      const saved = order();
      page.openEdit(saved);
      await settle(harness);
      choicesFlush();

      // Same customer and car, only the status differs: those two are not re-sent, so their saved names stay.
      page.saveOrder({
        customerId: 'user-1',
        carId: 'car-1',
        amount: 389000,
        payment: 'Full payment',
        status: 'Delivered',
        channel: 'Showroom',
      });
      const patch = ctrl.expectOne((r) => r.method === 'PATCH');
      expect(patch.request.url).toBe(`${ORDERS_URL}/order-1`);
      expect(patch.request.body).toEqual({ status: 'Delivered' });
      patch.flush(successBody(order({ status: 'Delivered' })));
      await settle(harness);

      expect(toasts().some((t) => t.title === 'Order updated')).toBe(true);
      answerReload();
    });

    it('closes without a request when nothing was changed', async () => {
      const { harness, page } = await openPage();
      page.openEdit(order());
      await settle(harness);
      choicesFlush();

      page.saveOrder({
        customerId: 'user-1',
        carId: 'car-1',
        amount: 389000,
        payment: 'Full payment',
        status: 'Processing',
        channel: 'Showroom',
      });

      ctrl.expectNone((r) => r.method === 'PATCH');
      expect(page.editing()).toBeNull();
    });

    it('keeps the form open and says why when the server refuses it', async () => {
      const { harness, page } = await openPage();
      page.openNew();
      await settle(harness);
      choicesFlush();

      page.saveOrder({
        customerId: 'gone',
        carId: 'car-1',
        amount: 1,
        payment: 'Lease',
        status: 'Pending',
        channel: 'Showroom',
      });
      ctrl
        .expectOne((r) => r.method === 'POST')
        .flush(
          errorBody('VALIDATION_ERROR', 'Request validation failed', 422, [
            { path: 'body.customerId', message: 'Customer not found' },
          ]),
          { status: 422, statusText: 'Unprocessable' },
        );
      await settle(harness);

      expect(toasts().find((t) => t.type === 'error')?.text).toContain(
        'customerId: Customer not found',
      );
      expect(page.creating()).toBe(true); // still open
      expect(page.saving()).toBe(false);
    });
  });

  describe('deleting', () => {
    it('deletes after confirmation and reloads', async () => {
      const { harness, page } = await openPage();

      page.deleting.set(order());
      page.confirmDelete();
      const del = ctrl.expectOne((r) => r.method === 'DELETE');
      expect(del.request.url).toBe(`${ORDERS_URL}/order-1`);
      del.flush(successBody(null, 'Order deleted successfully'));
      await settle(harness);

      expect(
        toasts().some((t) => t.title === 'Order deleted' && t.text.includes('#ORD-2041')),
      ).toBe(true);
      answerReload([]);
    });
  });

  describe('exporting', () => {
    it('saves every order, from every page, as a CSV with readable dates', async () => {
      const { harness, page } = await openPage();

      const saved: Blob[] = [];
      URL.createObjectURL = ((blob: Blob) => (saved.push(blob), 'blob:test')) as never;
      URL.revokeObjectURL = (() => undefined) as never;
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

      page.exportCsv();
      ctrl
        .expectOne(
          (r) =>
            r.url === ORDERS_URL && r.params.get('page') === '1' && r.params.get('limit') === '100',
        )
        .flush(pagedBody([order()], 150, 1, 100));
      ctrl
        .expectOne((r) => r.url === ORDERS_URL && r.params.get('page') === '2')
        .flush(
          pagedBody(
            [order({ id: 'o2', number: '#ORD-2040', customerName: 'Sara Khan' })],
            150,
            2,
            100,
          ),
        );
      await settle(harness);

      const text = await saved[0]?.text();
      expect(text).toContain('Order,Customer,Car,Amount,Payment,Status,Date');
      expect(text).toContain(
        '#ORD-2041,Arjun Mehta,Rolls-Royce Ghost Series II,389000,Full payment,Processing,27 Oct 2026',
      );
      expect(text).toContain('#ORD-2040,Sara Khan');
      expect(toasts().some((t) => t.title === 'Orders exported')).toBe(true);
    });
  });
});
