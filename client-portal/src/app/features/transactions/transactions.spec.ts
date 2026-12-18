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
import { Transactions } from '@app/features/transactions/transactions';
import { pagedBody, pause, settle, statsBody, verifyNoPending } from '@app/testing/api-fixtures';
import { errorBody, fullAccessAdmin } from '@app/testing/auth-fixtures';

const LEDGER_URL = '/api/v1/transactions';
const STATS_URL = '/api/v1/transactions/stats';

const txn = (over: Record<string, unknown> = {}) => ({
  id: 'txn-1',
  reference: 'TXN-90821',
  type: 'Deposit',
  party: 'Sara Khan',
  method: 'Card',
  amount: 84500,
  status: 'Completed',
  occurredAt: '2026-10-27T06:36:31.497Z',
  createdAt: '2026-10-27T06:36:31.497Z',
  updatedAt: '2026-10-27T06:36:31.497Z',
  ...over,
});

interface PageApi {
  exportCsv(): void;
}

describe('Transactions page', () => {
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
  const listRequests = () => ctrl.match((r) => r.url === LEDGER_URL && r.method === 'GET');
  const params = (req: TestRequest) => req.request.params;
  const rows = (el: HTMLElement) => Array.from(el.querySelectorAll('tbody tr'));

  async function openPage(items: object[] = [txn()], total = items.length) {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/transactions');
    await settle(harness);
    const page = harness.fixture.debugElement.query(By.directive(Transactions))
      .componentInstance as PageApi;
    ctrl.expectOne((r) => r.url === LEDGER_URL).flush(pagedBody(items, total));
    ctrl.expectOne(STATS_URL).flush(statsBody());
    await settle(harness);
    return { harness, page, el: harness.routeNativeElement as HTMLElement };
  }

  it('shows the ledger with readable money and dates, and the summary cards', async () => {
    const { el } = await openPage([
      txn(),
      txn({
        id: 'txn-2',
        reference: 'TXN-90817',
        type: 'Refund',
        party: 'Nisha Paul',
        amount: -5000,
        status: 'Failed',
      }),
    ]);

    expect(rows(el)).toHaveLength(2);
    const first = rows(el)[0]?.textContent;
    expect(first).toContain('TXN-90821');
    expect(first).toContain('Deposit'); // the type, as the second line under the reference
    expect(first).toContain('Sara Khan');
    expect(first).toContain('$84,500');
    expect(first).toContain('27 Oct 2026');
    expect(rows(el)[1]?.textContent).toContain('-$5,000'); // money going out is negative
    expect(el.querySelectorAll('app-stat-card')).toHaveLength(4);
  });

  it('has no add, edit or delete: the ledger is read-only', async () => {
    const { el } = await openPage();
    expect(el.querySelector('tbody [aria-label="Edit"]')).toBeNull();
    expect(el.querySelector('tbody [aria-label="Delete"]')).toBeNull();
    const buttons = Array.from(el.querySelectorAll('app-page-toolbar button')).map((b) =>
      b.textContent?.trim(),
    );
    expect(buttons.some((text) => text?.includes('Export'))).toBe(true);
    expect(buttons.some((text) => text?.includes('Add') || text?.includes('New'))).toBe(false);
  });

  it('offers the three statuses as filters and asks for the first page of eight', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/transactions');
    await settle(harness);

    const [request] = listRequests();
    expect(params(request as TestRequest).get('limit')).toBe('8');
    expect(params(request as TestRequest).get('page')).toBe('1');
    request?.flush(pagedBody([]));
    ctrl.expectOne(STATS_URL).flush(statsBody());
    await settle(harness);

    const chips = Array.from(
      (harness.routeNativeElement as HTMLElement).querySelectorAll('app-segmented button'),
    ).map((b) => b.textContent?.trim());
    expect(chips).toEqual(['All', 'Completed', 'Pending', 'Failed']);
  });

  it('searches after a pause and filters by status on the server', async () => {
    const { harness, el } = await openPage();

    const box = el.querySelector('app-data-table input[type=search]') as HTMLInputElement;
    box.value = 'sara';
    box.dispatchEvent(new Event('input'));
    await pause(350);
    await settle(harness);
    const [search] = listRequests();
    expect(params(search as TestRequest).get('q')).toBe('sara');
    search?.flush(pagedBody([txn()]));
    await settle(harness);

    (
      Array.from(el.querySelectorAll('app-segmented button')).find(
        (b) => b.textContent?.trim() === 'Failed',
      ) as HTMLButtonElement
    ).click();
    await settle(harness);
    const [filter] = listRequests();
    expect(params(filter as TestRequest).get('status')).toBe('Failed');
    expect(params(filter as TestRequest).get('q')).toBe('sara');
    filter?.flush(pagedBody([]));
  });

  it('pages with the server’s total', async () => {
    const { harness, el } = await openPage(
      Array.from({ length: 8 }, (_, i) => txn({ id: `t${i}` })),
      30,
    );

    expect(el.querySelector('.pager')?.textContent).toContain('Showing 1–8 of 30');
    (el.querySelector('[aria-label="Next page"]') as HTMLButtonElement).click();
    await settle(harness);
    const [next] = listRequests();
    expect(params(next as TestRequest).get('page')).toBe('2');
    next?.flush(
      pagedBody(
        Array.from({ length: 8 }, (_, i) => txn({ id: `n${i}` })),
        30,
        2,
      ),
    );
  });

  it('Refresh clears the search and fetches the list and the cards again', async () => {
    const { harness, el } = await openPage();
    const box = el.querySelector('app-data-table input[type=search]') as HTMLInputElement;
    box.value = 'zzz';
    box.dispatchEvent(new Event('input'));
    await pause(350);
    await settle(harness);
    listRequests()[0]?.flush(pagedBody([]));
    await settle(harness);

    const refresh = Array.from(el.querySelectorAll('app-page-toolbar button')).find((b) =>
      b.textContent?.includes('Refresh'),
    ) as HTMLButtonElement;
    refresh.click();
    await settle(harness);

    const last = listRequests().at(-1) as TestRequest;
    expect(params(last).has('q')).toBe(false);
    expect(box.value).toBe('');
    ctrl.expectOne(STATS_URL).flush(statsBody());
    last.flush(pagedBody([txn()]));
  });

  it('reports a failed load instead of failing silently', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/transactions');
    await settle(harness);

    listRequests()[0]?.flush(errorBody('INTERNAL_ERROR', 'Something went wrong', 500), {
      status: 500,
      statusText: 'Server Error',
    });
    ctrl.expectOne(STATS_URL).flush(statsBody());
    await settle(harness);

    expect(toasts().some((t) => t.type === 'error' && t.title === 'Ledger')).toBe(true);
  });

  it('exports every transaction from every page as a CSV', async () => {
    const { harness, page } = await openPage();
    const saved: Blob[] = [];
    URL.createObjectURL = ((blob: Blob) => (saved.push(blob), 'blob:test')) as never;
    URL.revokeObjectURL = (() => undefined) as never;
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    page.exportCsv();
    ctrl
      .expectOne(
        (r) =>
          r.url === LEDGER_URL && r.params.get('page') === '1' && r.params.get('limit') === '100',
      )
      .flush(pagedBody([txn()], 150, 1, 100));
    ctrl
      .expectOne((r) => r.url === LEDGER_URL && r.params.get('page') === '2')
      .flush(
        pagedBody(
          [
            txn({
              id: 'x',
              reference: 'TXN-90817',
              type: 'Refund',
              party: 'Nisha Paul',
              amount: -5000,
            }),
          ],
          150,
          2,
          100,
        ),
      );
    await settle(harness);

    const text = await saved[0]?.text();
    expect(text).toContain('Transaction,Type,Customer,Method,Amount,Status,Date');
    expect(text).toContain('TXN-90821,Deposit,Sara Khan,Card,84500,Completed,27 Oct 2026');
    expect(text).toContain('TXN-90817,Refund,Nisha Paul,Card,-5000');
    expect(toasts().some((t) => t.title === 'Ledger exported')).toBe(true);
  });
});
