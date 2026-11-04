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
import { Support } from '@app/features/support/support';
import { pagedBody, settle, statsBody, verifyNoPending } from '@app/testing/api-fixtures';
import { errorBody, fullAccessAdmin, successBody } from '@app/testing/auth-fixtures';

const TICKETS_URL = '/api/v1/support/tickets';
const STATS_URL = '/api/v1/support/tickets/stats';
const CHANNELS_URL = '/api/v1/support/channels';
const USERS_URL = '/api/v1/users';

const MIN = 60_000;
const ticket = (over: Record<string, unknown> = {}) => ({
  id: 't1',
  number: '#T-1042',
  subject: 'Payment stuck on "processing"',
  requester: 'Sara Khan',
  description: 'Card was charged twice.',
  priority: 'High',
  status: 'Open',
  createdAt: '2026-10-20T10:00:00.000Z',
  updatedAt: new Date(Date.now() - 10 * MIN).toISOString(),
  ...over,
});

const channels = [
  { id: 'c1', icon: 'message', label: 'Live chat', value: 'Avg. reply in 2 min', online: true },
  { id: 'c2', icon: 'phone', label: 'Phone', value: '+1 555 010 7000', online: false },
];

interface PageApi {
  saveTicket(draft: object): void;
  confirmDelete(): void;
  openNew(): void;
  openEdit(ticket: object): void;
  creating: { (): boolean };
  editing: { (): unknown };
  deleting: { set(value: unknown): void };
  saving: { (): boolean };
}

describe('Support page', () => {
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
  const listRequests = () => ctrl.match((r) => r.url === TICKETS_URL && r.method === 'GET');
  const params = (req: TestRequest) => req.request.params;
  const rows = (el: HTMLElement) => Array.from(el.querySelectorAll('tbody tr'));

  /** Answers the three requests a (re)load makes. */
  function answerReload(tickets: object[] = [ticket()]) {
    listRequests().forEach((r) => r.flush(pagedBody(tickets, tickets.length, 1, 6)));
    ctrl.expectOne(STATS_URL).flush(statsBody());
    ctrl.expectOne(CHANNELS_URL).flush(successBody(channels));
  }

  async function openPage(tickets: object[] = [ticket()]) {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/support');
    await settle(harness);
    const page = harness.fixture.debugElement.query(By.directive(Support))
      .componentInstance as PageApi;
    answerReload(tickets);
    await settle(harness);
    return { harness, page, el: harness.routeNativeElement as HTMLElement };
  }

  describe('loading', () => {
    it('shows each ticket with its number and how long ago it changed, the cards and the channels', async () => {
      const { el } = await openPage([
        ticket(),
        ticket({ id: 't2', number: '#T-1041', status: 'In progress', priority: 'Medium' }),
      ]);

      expect(rows(el)).toHaveLength(2);
      const first = rows(el)[0]?.textContent;
      expect(first).toContain('Payment stuck');
      expect(first).toContain('#T-1042');
      expect(first).toContain('Sara Khan');
      expect(first).toContain('High');
      expect(first).toContain('10 min ago');
      expect(el.querySelectorAll('app-stat-card')).toHaveLength(4);
      const contact = el.querySelector('.channels')?.textContent;
      expect(contact).toContain('Live chat');
      expect(contact).toContain('Online');
      expect(contact).toContain('Offline');
    });

    it('offers the four statuses as filters, and asks for the first page of six', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/support');
      await settle(harness);

      const [request] = listRequests();
      expect(params(request as TestRequest).get('limit')).toBe('6');
      request?.flush(pagedBody([], 0, 1, 6));
      ctrl.expectOne(STATS_URL).flush(statsBody());
      ctrl.expectOne(CHANNELS_URL).flush(successBody([]));
      await settle(harness);

      const chips = Array.from(
        (harness.routeNativeElement as HTMLElement).querySelectorAll('app-segmented button'),
      ).map((b) => b.textContent?.trim());
      expect(chips).toEqual(['All', 'Open', 'In progress', 'Resolved', 'Closed']);
    });

    it('reports a failed load instead of failing silently', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/support');
      await settle(harness);

      listRequests()[0]?.flush(errorBody('INTERNAL_ERROR', 'Something went wrong', 500), {
        status: 500,
        statusText: 'Server Error',
      });
      ctrl.expectOne(STATS_URL).flush(statsBody());
      ctrl.expectOne(CHANNELS_URL).flush(successBody([]));
      await settle(harness);

      expect(toasts().some((t) => t.type === 'error' && t.title === 'Tickets')).toBe(true);
    });
  });

  describe('Refresh', () => {
    it('fetches the tickets, the cards and the channels again', async () => {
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

  describe('opening and editing', () => {
    const draft = {
      subject: 'Cannot upload car photos',
      requester: 'Vikram Sen',
      description: '',
      priority: 'Medium',
      status: 'Open',
    };

    it('does not fetch the customer suggestions until the form is opened', async () => {
      const { harness, page } = await openPage();
      ctrl.expectNone((r) => r.url === USERS_URL);

      page.openNew();
      await settle(harness);
      const request = ctrl.expectOne((r) => r.url === USERS_URL);
      request.flush(pagedBody([{ id: 'u1', name: 'Sara Khan', role: 'Buyer' }], 1, 1, 100));
      await settle(harness);
      expect(page.creating()).toBe(true);
    });

    it('creates a ticket: sends the draft, confirms with its number, closes the form and reloads', async () => {
      const { harness, page } = await openPage();
      page.saveTicket(draft);
      expect(page.saving()).toBe(true);

      const post = ctrl.expectOne((r) => r.url === TICKETS_URL && r.method === 'POST');
      expect(post.request.body).toEqual(draft);
      post.flush(successBody(ticket({ id: 'new', number: '#T-1043', ...draft }), 'Created'), {
        status: 201,
        statusText: 'Created',
      });
      await settle(harness);

      expect(page.saving()).toBe(false);
      expect(
        toasts().some((t) => t.title === 'Ticket created' && t.text.includes('#T-1043')),
      ).toBe(true);
      answerReload();
    });

    it('keeps the form open and explains when the server refuses it', async () => {
      const { harness, page } = await openPage();
      page.openNew();
      page.saveTicket({ ...draft, subject: 'x'.repeat(300) });

      ctrl
        .expectOne((r) => r.method === 'POST')
        .flush(
          errorBody('VALIDATION_ERROR', 'Request validation failed', 422, [
            { path: 'body.subject', message: 'Too big' },
          ]),
          { status: 422, statusText: 'Unprocessable' },
        );
      await settle(harness);
      ctrl.match((r) => r.url === USERS_URL).forEach((r) => r.flush(pagedBody([])));

      expect(toasts().find((t) => t.type === 'error')?.text).toContain('subject: Too big');
      expect(page.creating()).toBe(true);
    });

    it('sends only the fields that changed when editing', async () => {
      const { harness, page } = await openPage();
      page.openEdit(ticket());
      page.saveTicket({
        subject: 'Payment stuck on "processing"',
        requester: 'Sara Khan',
        description: 'Card was charged twice.',
        priority: 'High',
        status: 'Resolved',
      });

      const patch = ctrl.expectOne((r) => r.method === 'PATCH');
      expect(patch.request.url).toBe(`${TICKETS_URL}/t1`);
      expect(patch.request.body).toEqual({ status: 'Resolved' });
      patch.flush(successBody(ticket({ status: 'Resolved' })));
      await settle(harness);
      ctrl.match((r) => r.url === USERS_URL).forEach((r) => r.flush(pagedBody([])));

      expect(toasts().some((t) => t.title === 'Ticket updated')).toBe(true);
      answerReload();
    });

    it('sends nothing, and just closes, when an edit changed nothing', async () => {
      const { harness, page } = await openPage();
      page.openEdit(ticket({ description: undefined }));
      page.saveTicket({
        subject: 'Payment stuck on "processing"',
        requester: 'Sara Khan',
        description: '',
        priority: 'High',
        status: 'Open',
      });
      await settle(harness);
      ctrl.match((r) => r.url === USERS_URL).forEach((r) => r.flush(pagedBody([])));

      ctrl.expectNone((r) => r.method === 'PATCH');
      expect(page.editing()).toBeNull();
    });
  });

  describe('deleting', () => {
    it('deletes after confirmation and reloads', async () => {
      const { harness, page } = await openPage();
      page.deleting.set(ticket());
      page.confirmDelete();

      const del = ctrl.expectOne((r) => r.method === 'DELETE');
      expect(del.request.url).toBe(`${TICKETS_URL}/t1`);
      del.flush(successBody(null, 'Ticket deleted successfully'));
      await settle(harness);

      expect(toasts().some((t) => t.title === 'Ticket deleted')).toBe(true);
      answerReload([]);
    });
  });
});
