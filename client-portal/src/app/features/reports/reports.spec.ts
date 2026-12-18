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
import { Reports } from '@app/features/reports/reports';
import { pagedBody, settle, statsBody, verifyNoPending } from '@app/testing/api-fixtures';
import { errorBody, fullAccessAdmin, successBody } from '@app/testing/auth-fixtures';

const REPORTS_URL = '/api/v1/reports';
const STATS_URL = '/api/v1/reports/stats';
const SCHEDULES_URL = '/api/v1/reports/schedules';

const report = (over: Record<string, unknown> = {}) => ({
  id: 'r1',
  key: 'inventory',
  title: 'Inventory snapshot',
  description: 'Every listed car with status, age and asking price.',
  icon: 'car',
  formats: ['CSV', 'XLSX'],
  lastGeneratedAt: new Date(Date.now() - 3 * 3_600_000).toISOString(),
  createdAt: '2026-01-14T10:00:00.000Z',
  updatedAt: '2026-10-27T10:00:00.000Z',
  ...over,
});

const schedule = (over: Record<string, unknown> = {}) => ({
  id: 's1',
  name: 'Inventory snapshot',
  frequency: 'Weekly',
  nextRunAt: '2026-11-02T08:00:00.000Z',
  recipients: 'Sales team',
  status: 'Active',
  createdAt: '2026-01-14T10:00:00.000Z',
  updatedAt: '2026-10-27T10:00:00.000Z',
  ...over,
});

interface PageApi {
  download(report: object, format: string): void;
  saveSchedule(draft: object): void;
  confirmDelete(): void;
  creating: { (): boolean; set(value: boolean): void };
  editing: { (): unknown; set(value: unknown): void };
  deleting: { set(value: unknown): void };
  saving: { (): boolean };
  downloading: { (): string | null };
}

describe('Reports page', () => {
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
  const scheduleRequests = () =>
    ctrl.match((r) => r.url === SCHEDULES_URL && r.method === 'GET');
  const params = (req: TestRequest) => req.request.params;

  /** Answers the three requests a (re)load makes. */
  function answerReload(reports: object[] = [report()], schedules: object[] = [schedule()]) {
    ctrl.expectOne((r) => r.url === REPORTS_URL).flush(successBody(reports));
    ctrl.expectOne(STATS_URL).flush(statsBody());
    scheduleRequests().forEach((r) => r.flush(pagedBody(schedules, schedules.length, 1, 5)));
  }

  async function openPage(reports: object[] = [report()], schedules: object[] = [schedule()]) {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/reports');
    await settle(harness);
    const page = harness.fixture.debugElement.query(By.directive(Reports))
      .componentInstance as PageApi;
    answerReload(reports, schedules);
    await settle(harness);
    return { harness, page, el: harness.routeNativeElement as HTMLElement };
  }

  describe('loading', () => {
    it('shows each report with how long ago it was last generated, and the summary cards', async () => {
      const { el } = await openPage([
        report(),
        report({ id: 'r2', key: 'sales', title: 'Monthly sales report', lastGeneratedAt: undefined }),
      ]);

      const cards = Array.from(el.querySelectorAll('article.card'));
      expect(cards).toHaveLength(2);
      expect(cards[0]?.textContent).toContain('Inventory snapshot');
      expect(cards[0]?.textContent).toContain('3 hours ago');
      expect(cards[1]?.textContent).toContain('Never');
      expect(el.querySelectorAll('app-stat-card')).toHaveLength(4);
    });

    it('offers each report in the formats the server lists', async () => {
      const { el } = await openPage();
      const formats = Array.from(el.querySelectorAll('article.card .format')).map((b) =>
        b.textContent?.trim(),
      );
      expect(formats).toEqual(['CSV', 'XLSX']);
    });

    it('shows each schedule with its next run date and time', async () => {
      const { el } = await openPage();
      const row = el.querySelector('app-data-table tbody tr')?.textContent as string;

      expect(row).toContain('Inventory snapshot');
      expect(row).toContain('Weekly');
      expect(row).toContain('Sales team');
      expect(row).toMatch(/0[1-3] Nov 2026, \d{2}:\d{2}/); // the zone decides the day, not the format
      expect(row).toContain('Active');
    });

    it('asks for the first page of five schedules', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/reports');
      await settle(harness);

      const [request] = scheduleRequests();
      expect(params(request as TestRequest).get('limit')).toBe('5');
      expect(params(request as TestRequest).get('page')).toBe('1');
      request?.flush(pagedBody([], 0, 1, 5));
      ctrl.expectOne((r) => r.url === REPORTS_URL).flush(successBody([]));
      ctrl.expectOne(STATS_URL).flush(statsBody());
    });

    it('reports a failed load instead of failing silently', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/reports');
      await settle(harness);

      ctrl
        .expectOne((r) => r.url === REPORTS_URL)
        .flush(errorBody('INTERNAL_ERROR', 'Something went wrong', 500), {
          status: 500,
          statusText: 'Server Error',
        });
      ctrl.expectOne(STATS_URL).flush(statsBody());
      scheduleRequests().forEach((r) => r.flush(pagedBody([], 0, 1, 5)));
      await settle(harness);

      expect(toasts().some((t) => t.type === 'error' && t.title === 'Reports')).toBe(true);
    });
  });

  describe('Refresh', () => {
    it('fetches the reports, the cards and the schedules again', async () => {
      const { harness, el } = await openPage();
      (
        Array.from(el.querySelectorAll('app-page-toolbar button')).find((b) =>
          b.textContent?.includes('Refresh'),
        ) as HTMLButtonElement
      ).click();
      await settle(harness);

      answerReload();
    });
  });

  describe('downloading', () => {
    let saved: string[];

    beforeEach(() => {
      saved = [];
      URL.createObjectURL = (() => 'blob:test') as never;
      URL.revokeObjectURL = (() => undefined) as never;
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
        this: HTMLAnchorElement,
      ) {
        saved.push(this.download);
      });
    });

    const downloadRequest = () =>
      ctrl.expectOne((r) => r.url === `${REPORTS_URL}/r1/download`);

    it('asks the server for the file, saves it under the name it suggests, and reloads', async () => {
      const { harness, page } = await openPage();
      page.download(report(), 'CSV');
      expect(page.downloading()).toBe('r1:CSV');

      const request = downloadRequest();
      expect(request.request.params.get('format')).toBe('CSV');
      expect(request.request.responseType).toBe('blob');
      request.flush(new Blob(['a,b']), {
        headers: { 'Content-Disposition': 'attachment; filename="inventory-report-2026-10-27.csv"' },
      });
      await settle(harness);

      expect(saved).toEqual(['inventory-report-2026-10-27.csv']);
      expect(page.downloading()).toBeNull();
      expect(toasts().some((t) => t.title === 'Inventory snapshot exported')).toBe(true);
      answerReload(); // the run moved "last generated" and the cards
    });

    it('does not start a second download while one is running', async () => {
      const { harness, page } = await openPage();
      page.download(report(), 'CSV');
      page.download(report(), 'XLSX');

      expect(ctrl.match((r) => r.url.endsWith('/download'))).toHaveLength(1);
      await settle(harness);
    });

    it('says so, without calling it a failure, when a format is not available yet', async () => {
      const { harness, page } = await openPage();
      page.download(report(), 'XLSX');

      downloadRequest().flush(
        new Blob([
          JSON.stringify(
            errorBody(
              'NOT_IMPLEMENTED',
              'XLSX export is not available yet, download the CSV instead',
              501,
            ),
          ),
        ]),
        { status: 501, statusText: 'Not Implemented' },
      );
      await settle(harness);

      const info = toasts().find((t) => t.type === 'info');
      expect(info?.text).toContain('download the CSV instead');
      expect(toasts().some((t) => t.type === 'error')).toBe(false);
      expect(saved).toEqual([]);
      expect(page.downloading()).toBeNull();
    });

    it('explains any other failure in a toast, even though the answer arrives as a file', async () => {
      const { harness, page } = await openPage();
      page.download(report(), 'CSV');

      downloadRequest().flush(
        new Blob([JSON.stringify(errorBody('NOT_FOUND', 'Report not found', 404))]),
        { status: 404, statusText: 'Not Found' },
      );
      await settle(harness);

      expect(toasts().find((t) => t.type === 'error')?.text).toContain('Report not found');
    });
  });

  describe('scheduling', () => {
    const draft = {
      name: 'Inventory snapshot',
      frequency: 'Weekly',
      nextRunAt: '2026-11-09T08:00:00.000Z',
      recipients: 'Sales team',
      status: 'Active',
    };

    it('creates a schedule: sends the draft, confirms, closes the form and reloads', async () => {
      const { harness, page } = await openPage();
      page.creating.set(true);
      page.saveSchedule(draft);
      expect(page.saving()).toBe(true);

      const post = ctrl.expectOne((r) => r.url === SCHEDULES_URL && r.method === 'POST');
      expect(post.request.body).toEqual(draft);
      post.flush(successBody(schedule(draft), 'Schedule created successfully'), {
        status: 201,
        statusText: 'Created',
      });
      await settle(harness);

      expect(page.saving()).toBe(false);
      expect(page.creating()).toBe(false);
      expect(toasts().some((t) => t.title === 'Report scheduled')).toBe(true);
      answerReload();
    });

    it('keeps the form open and explains when the server refuses it', async () => {
      const { harness, page } = await openPage();
      page.creating.set(true);
      page.saveSchedule({ ...draft, recipients: 'x'.repeat(300) });

      ctrl
        .expectOne((r) => r.method === 'POST')
        .flush(
          errorBody('VALIDATION_ERROR', 'Request validation failed', 422, [
            { path: 'body.recipients', message: 'Too big' },
          ]),
          { status: 422, statusText: 'Unprocessable' },
        );
      await settle(harness);

      expect(toasts().find((t) => t.type === 'error')?.text).toContain('recipients: Too big');
      expect(page.creating()).toBe(true);
      expect(page.saving()).toBe(false);
    });

    it('sends only the fields that changed when editing', async () => {
      const { harness, page } = await openPage();
      page.editing.set(schedule());
      page.saveSchedule({
        name: 'Inventory snapshot',
        frequency: 'Daily',
        nextRunAt: '2026-11-02T08:00:00.000Z',
        recipients: 'Sales team',
        status: 'Active',
      });

      const patch = ctrl.expectOne((r) => r.method === 'PATCH');
      expect(patch.request.url).toBe(`${SCHEDULES_URL}/s1`);
      expect(patch.request.body).toEqual({ frequency: 'Daily' });
      patch.flush(successBody(schedule({ frequency: 'Daily' })));
      await settle(harness);

      expect(toasts().some((t) => t.title === 'Schedule updated')).toBe(true);
      answerReload();
    });

    it('sends nothing, and just closes, when an edit changed nothing', async () => {
      const { page } = await openPage();
      page.editing.set(schedule());
      page.saveSchedule({
        name: 'Inventory snapshot',
        frequency: 'Weekly',
        nextRunAt: '2026-11-02T08:00:00.000Z',
        recipients: 'Sales team',
        status: 'Active',
      });

      ctrl.expectNone((r) => r.method === 'PATCH');
      expect(page.editing()).toBeNull();
    });

    it('deletes after confirmation and reloads', async () => {
      const { harness, page } = await openPage();
      page.deleting.set(schedule());
      page.confirmDelete();

      const del = ctrl.expectOne((r) => r.method === 'DELETE');
      expect(del.request.url).toBe(`${SCHEDULES_URL}/s1`);
      del.flush(successBody(null, 'Schedule deleted successfully'));
      await settle(harness);

      expect(toasts().some((t) => t.title === 'Schedule deleted')).toBe(true);
      answerReload([report()], []);
    });
  });
});
