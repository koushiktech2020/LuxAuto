import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '@app/app.routes';
import { authInterceptor } from '@app/core/auth/auth.interceptor';
import { AuthService } from '@app/core/auth/auth.service';
import { ToastService } from '@app/core/services/toast';
import { Cars } from '@app/features/cars/cars';
import { verifyNoPending } from '@app/testing/api-fixtures';
import { errorBody, fullAccessAdmin, successBody } from '@app/testing/auth-fixtures';

const CARS_URL = '/api/v1/cars';
const STATS_URL = '/api/v1/cars/stats';

const car = (over: Record<string, unknown> = {}) => ({
  id: 'car-1',
  name: 'Ghost Series II',
  brand: 'Rolls-Royce',
  year: 2024,
  price: 389000,
  mileage: 1200,
  status: 'Available',
  listedAt: '2026-10-11T12:00:00.000Z',
  createdAt: '2026-10-11T12:00:00.000Z',
  updatedAt: '2026-10-11T12:00:00.000Z',
  ...over,
});

/** A list response the way the API sends it: rows in `data`, paging in `meta`. */
const listBody = (cars: object[], total = cars.length, page = 1, limit = 8) =>
  successBody(cars, 'Cars fetched successfully', {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  });

const statsBody = () =>
  successBody(
    ['listed', 'available', 'reserved', 'sold'].map((id, i) => ({
      id,
      title: id,
      value: 10 - i,
      format: 'number',
      change: 5,
      icon: 'car',
      trend: [1, 2, 3, 4, 5, 6, 7, 8],
    })),
  );

describe('Cars page', () => {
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

  /**
   * Lets effects run and resources start their requests. `whenStable()` is no use here: the
   * HTTP client counts an unanswered request as pending work, so it would wait for a reply that
   * only the test can send.
   */
  async function settle(harness: RouterTestingHarness) {
    for (let i = 0; i < 4; i++) {
      harness.detectChanges();
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    harness.detectChanges();
  }

  /** Opens the page and answers its first two requests (the list and the summary). */
  async function openPage(cars: object[] = [car()], total = cars.length) {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/car-management');
    await settle(harness);
    // The page sits inside the layout shell, so it is found in the rendered tree.
    const page = harness.fixture.debugElement.query(By.directive(Cars))
      .componentInstance as PageApi;
    ctrl.expectOne((r) => r.url === CARS_URL).flush(listBody(cars, total));
    ctrl.expectOne(STATS_URL).flush(statsBody());
    await settle(harness);
    return { harness, page, el: harness.routeNativeElement as HTMLElement };
  }

  /** The members of the page the tests reach into (they are `protected` in the class). */
  interface PageApi {
    saveCar(draft: object): void;
    confirmDelete(): void;
    exportCsv(): void;
    editing: { set(value: unknown): void };
    deleting: { set(value: unknown): void };
    adding: { (): boolean; set(value: boolean): void };
    saving: { (): boolean };
  }

  const listRequests = () => ctrl.match((r) => r.url === CARS_URL && r.method === 'GET');
  const params = (req: TestRequest) => req.request.params;
  const rows = (el: HTMLElement) => Array.from(el.querySelectorAll('tbody tr'));
  const toasts = () => TestBed.inject(ToastService).messages();

  function type(el: HTMLElement, value: string) {
    const input = el.querySelector('app-data-table input[type=search]') as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }
  const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  describe('loading', () => {
    it('shows the inventory and the summary cards that the API sent', async () => {
      const { el } = await openPage([
        car(),
        car({ id: 'car-2', name: '296 GTB', brand: 'Ferrari' }),
      ]);

      expect(rows(el)).toHaveLength(2);
      expect(rows(el)[0]?.textContent).toContain('Ghost Series II');
      expect(rows(el)[0]?.textContent).toContain('Rolls-Royce');
      expect(rows(el)[0]?.textContent).toContain('$389,000');
      expect(rows(el)[0]?.textContent).toContain('11 Oct 2026'); // an ISO date, shown readably
      expect(el.querySelectorAll('app-stat-card')).toHaveLength(4);
      expect(el.querySelector('.pager')?.textContent).toContain('Showing 1–2 of 2');
    });

    it('asks for the first page with the table’s page size and nothing else', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/car-management');
      await settle(harness);

      const [request, ...others] = listRequests();
      expect(others).toHaveLength(0);
      expect(params(request as TestRequest).get('page')).toBe('1');
      expect(params(request as TestRequest).get('limit')).toBe('8');
      expect(params(request as TestRequest).has('q')).toBe(false);
      expect(params(request as TestRequest).has('status')).toBe(false);
      request?.flush(listBody([]));
      ctrl.expectOne(STATS_URL).flush(statsBody());
    });

    it('says so, instead of failing silently, when the inventory cannot be loaded', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/car-management');
      await settle(harness);

      listRequests()[0]?.flush(errorBody('INTERNAL_ERROR', 'Something went wrong', 500), {
        status: 500,
        statusText: 'Server Error',
      });
      ctrl.expectOne(STATS_URL).flush(statsBody());
      await settle(harness);

      expect(toasts().some((t) => t.type === 'error' && t.title === 'Inventory')).toBe(true);
    });
  });

  describe('searching, filtering and paging are done by the server', () => {
    it('searches after a pause in typing, from page one', async () => {
      const { harness, el } = await openPage();

      type(el, 'ferr');
      type(el, 'ferra'); // typing on: no request per keystroke
      await settle(harness);
      expect(listRequests()).toHaveLength(0);

      await pause(350);
      await settle(harness);
      const [request, ...others] = listRequests();
      expect(others).toHaveLength(0);
      expect(params(request as TestRequest).get('q')).toBe('ferra');
      expect(params(request as TestRequest).get('page')).toBe('1');
      request?.flush(listBody([car({ name: '296 GTB', brand: 'Ferrari' })]));
      await settle(harness);

      expect(rows(el)).toHaveLength(1);
    });

    it('filters by status through the API', async () => {
      const { harness, el } = await openPage();

      const sold = Array.from(el.querySelectorAll('app-segmented button')).find(
        (button) => button.textContent?.trim() === 'Sold',
      ) as HTMLButtonElement;
      sold.click();
      await settle(harness);

      const [request] = listRequests();
      expect(params(request as TestRequest).get('status')).toBe('Sold');
      request?.flush(listBody([car({ status: 'Sold' })]));
    });

    it('pages with the server’s total, not with the rows it holds', async () => {
      const { harness, el } = await openPage(
        Array.from({ length: 8 }, (_, i) => car({ id: `c${i}` })),
        20,
      );

      expect(el.querySelector('.pager')?.textContent).toContain('Showing 1–8 of 20');
      expect(el.querySelector('.pager')?.textContent).toContain('1 / 3');

      (el.querySelector('[aria-label="Next page"]') as HTMLButtonElement).click();
      await settle(harness);
      const [request] = listRequests();
      expect(params(request as TestRequest).get('page')).toBe('2');
      request?.flush(
        listBody(
          Array.from({ length: 8 }, (_, i) => car({ id: `d${i}` })),
          20,
          2,
        ),
      );
      await settle(harness);

      expect(el.querySelector('.pager')?.textContent).toContain('Showing 9–16 of 20');
    });

    it('keeps the old rows in view while the next page loads', async () => {
      const { harness, el } = await openPage(
        Array.from({ length: 8 }, (_, i) => car({ id: `c${i}` })),
        20,
      );

      (el.querySelector('[aria-label="Next page"]') as HTMLButtonElement).click();
      await settle(harness);

      expect(rows(el)).toHaveLength(8); // not empty while waiting
      expect(el.querySelector('.scroll')?.classList).toContain('loading');
      listRequests()[0]?.flush(listBody([car({ id: 'x' })], 20, 2));
    });
  });

  describe('Refresh', () => {
    const refreshButton = (el: HTMLElement) =>
      Array.from(el.querySelectorAll('app-page-toolbar button')).find((b) =>
        b.textContent?.includes('Refresh'),
      ) as HTMLButtonElement;

    it('puts the search, filter and page back to the start and fetches fresh data', async () => {
      const { harness, el } = await openPage(
        Array.from({ length: 8 }, (_, i) => car({ id: `c${i}` })),
        30,
      );

      // Search, then a filter, then page 2, so the table is well away from its starting state.
      type(el, 'ghost');
      await pause(350);
      await settle(harness);
      listRequests()[0]?.flush(
        listBody(
          Array.from({ length: 8 }, (_, i) => car({ id: `s${i}` })),
          30,
        ),
      );
      await settle(harness);
      (
        Array.from(el.querySelectorAll('app-segmented button')).find(
          (b) => b.textContent?.trim() === 'Sold',
        ) as HTMLButtonElement
      ).click();
      await settle(harness);
      listRequests()[0]?.flush(
        listBody(
          Array.from({ length: 8 }, (_, i) => car({ id: `f${i}` })),
          30,
        ),
      );
      await settle(harness);
      (el.querySelector('[aria-label="Next page"]') as HTMLButtonElement).click();
      await settle(harness);
      const moved = listRequests()[0] as TestRequest;
      expect([
        params(moved).get('q'),
        params(moved).get('status'),
        params(moved).get('page'),
      ]).toEqual(['ghost', 'Sold', '2']);
      moved.flush(
        listBody(
          Array.from({ length: 8 }, (_, i) => car({ id: `p${i}` })),
          30,
          2,
        ),
      );
      await settle(harness);

      refreshButton(el).click();
      await settle(harness);

      const requests = listRequests();
      const last = requests.at(-1) as TestRequest;
      expect(params(last).get('page')).toBe('1');
      expect(params(last).has('q')).toBe(false);
      expect(params(last).has('status')).toBe(false);
      expect(
        (el.querySelector('app-data-table input[type=search]') as HTMLInputElement).value,
      ).toBe('');
      expect(
        el
          .querySelector('app-segmented [aria-checked=true], app-segmented .active')
          ?.textContent?.trim(),
      ).toBe('All');
      // The summary cards are refreshed too, not just the table.
      ctrl.expectOne(STATS_URL).flush(statsBody());
      last.flush(listBody([car()], 1));
      for (const stale of requests.slice(0, -1)) {
        expect(stale.cancelled).toBe(true);
      }
    });

    it('also clears a search brought in from the header (?q=), so the page really starts over', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/car-management?q=ghost');
      await settle(harness);

      const [first, ...others] = listRequests();
      expect(others).toHaveLength(0); // one request, already carrying the header's search
      expect(params(first as TestRequest).get('q')).toBe('ghost');
      first?.flush(listBody([car()]));
      ctrl.expectOne(STATS_URL).flush(statsBody());
      await settle(harness);

      const el = harness.routeNativeElement as HTMLElement;
      const box = () => el.querySelector('app-data-table input[type=search]') as HTMLInputElement;
      expect(box().value).toBe('ghost');

      refreshButton(el).click();
      await settle(harness);

      expect(TestBed.inject(Router).url).toBe('/car-management'); // ?q= is gone from the address
      expect(box().value).toBe('');
      const last = listRequests().at(-1) as TestRequest;
      expect(params(last).has('q')).toBe(false);
      last.flush(listBody([car()]));
      ctrl.expectOne(STATS_URL).flush(statsBody());
    });

    it('fetches again even when nothing has been changed', async () => {
      const { harness, el } = await openPage();

      refreshButton(el).click();
      await settle(harness);

      const [list, ...extra] = listRequests();
      expect(extra).toHaveLength(0);
      expect(params(list as TestRequest).get('page')).toBe('1');
      ctrl.expectOne(STATS_URL).flush(statsBody());
      list?.flush(listBody([car(), car({ id: 'new', name: 'Just listed' })]));
      await settle(harness);

      expect(rows(el)).toHaveLength(2);
    });

    it('is disabled, and spins, while it loads', async () => {
      const { harness, el } = await openPage();

      refreshButton(el).click();
      await settle(harness);

      expect(refreshButton(el).disabled).toBe(true);
      expect(refreshButton(el).querySelector('.spin')).not.toBeNull();
      listRequests()[0]?.flush(listBody([car()]));
      ctrl.expectOne(STATS_URL).flush(statsBody());
      await settle(harness);
      expect(refreshButton(el).disabled).toBe(false);
    });
  });

  describe('changing cars', () => {
    const draft = {
      name: '812',
      brand: 'Ferrari',
      year: 2023,
      price: 340000,
      mileage: 900,
      status: 'Available',
    };

    it('adds a car: sends the form, confirms, closes the form and reloads list and summary', async () => {
      const { harness, page } = await openPage();
      page.adding.set(true);
      page.saveCar(draft);
      expect(page.saving()).toBe(true);

      const post = ctrl.expectOne((r) => r.url === CARS_URL && r.method === 'POST');
      expect(post.request.body).toEqual(draft); // exactly the draft: no id, no dates
      post.flush(successBody(car({ id: 'new', ...draft }), 'Car created successfully'), {
        status: 201,
        statusText: 'Created',
      });
      await settle(harness);

      expect(page.saving()).toBe(false);
      expect(page.adding()).toBe(false); // the form closed
      expect(toasts().some((t) => t.type === 'success' && t.title === 'Car added')).toBe(true);
      expect(listRequests().length).toBeGreaterThan(0); // reloaded
      ctrl.expectOne(STATS_URL).flush(statsBody());
      listRequests().forEach((r) => r.flush(listBody([car()])));
    });

    it('edits a car with PATCH on its id', async () => {
      const { harness, page } = await openPage();
      page.editing.set(car());
      page.saveCar({ ...draft, price: 1 });

      const patch = ctrl.expectOne((r) => r.method === 'PATCH');
      expect(patch.request.url).toBe(`${CARS_URL}/car-1`);
      expect(patch.request.body.price).toBe(1);
      patch.flush(successBody(car({ price: 1 })));
      await settle(harness);

      expect(toasts().some((t) => t.title === 'Car updated')).toBe(true);
      ctrl.expectOne(STATS_URL).flush(statsBody());
      listRequests().forEach((r) => r.flush(listBody([car({ price: 1 })])));
    });

    it('keeps the form open and explains when the server refuses it', async () => {
      const { harness, page } = await openPage();
      page.editing.set(car());
      page.saveCar({ ...draft, year: 3000 });

      ctrl
        .expectOne((r) => r.method === 'PATCH')
        .flush(
          errorBody('VALIDATION_ERROR', 'Request validation failed', 422, [
            { path: 'body.year', message: 'Too big: expected number to be <=2027' },
          ]),
          { status: 422, statusText: 'Unprocessable' },
        );
      await settle(harness);

      const message = toasts().find((t) => t.type === 'error');
      expect(message?.text).toContain('year: Too big');
      expect(page.saving()).toBe(false); // the button works again so it can be fixed and resent
      expect(listRequests()).toHaveLength(0); // nothing was reloaded: nothing changed
    });

    it('deletes after confirmation, and shows why when the car cannot be deleted', async () => {
      const { harness, page } = await openPage();

      page.deleting.set(car());
      page.confirmDelete();
      const del = ctrl.expectOne((r) => r.method === 'DELETE');
      expect(del.request.url).toBe(`${CARS_URL}/car-1`);
      del.flush(successBody(null, 'Car deleted successfully'));
      await settle(harness);
      expect(toasts().some((t) => t.title === 'Car deleted')).toBe(true);
      ctrl.expectOne(STATS_URL).flush(statsBody());
      listRequests().forEach((r) => r.flush(listBody([])));

      page.deleting.set(car({ id: 'car-2' }));
      page.confirmDelete();
      ctrl
        .expectOne((r) => r.method === 'DELETE')
        .flush(
          errorBody(
            'CONFLICT',
            'This car has orders and cannot be deleted. Mark it as Sold instead.',
            409,
          ),
          { status: 409, statusText: 'Conflict' },
        );
      await settle(harness);
      expect(toasts().some((t) => t.text.includes('has orders and cannot be deleted'))).toBe(true);
    });
  });

  describe('exporting', () => {
    it('fetches every page from the server and saves them as one CSV with readable dates', async () => {
      const { harness, page } = await openPage();

      const saved: Blob[] = [];
      URL.createObjectURL = ((blob: Blob) => (saved.push(blob), 'blob:test')) as never;
      URL.revokeObjectURL = (() => undefined) as never;
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

      page.exportCsv();
      // 150 cars in all: the server's largest page is 100, so two requests are needed.
      ctrl
        .expectOne(
          (r) =>
            r.url === CARS_URL && r.params.get('page') === '1' && r.params.get('limit') === '100',
        )
        .flush(listBody([car({ id: 'a' })], 150, 1, 100));
      ctrl
        .expectOne((r) => r.url === CARS_URL && r.params.get('page') === '2')
        .flush(listBody([car({ id: 'b', name: '296 GTB', brand: 'Ferrari' })], 150, 2, 100));
      await settle(harness);

      expect(saved).toHaveLength(1);
      const text = await saved[0]?.text();
      expect(text).toContain('Car,Brand,Year,Price,Mileage (km),Status,Listed');
      expect(text).toContain('Ghost Series II,Rolls-Royce,2024,389000,1200,Available,11 Oct 2026');
      expect(text).toContain('296 GTB,Ferrari');
      expect(toasts().some((t) => t.title === 'Inventory exported')).toBe(true);
    });
  });
});
