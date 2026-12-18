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
import { Users } from '@app/features/users/users';
import { pagedBody, pause, settle, statsBody, verifyNoPending } from '@app/testing/api-fixtures';
import { errorBody, fullAccessAdmin, successBody } from '@app/testing/auth-fixtures';

const USERS_URL = '/api/v1/users';
const STATS_URL = '/api/v1/users/stats';

const MIN = 60_000;
const user = (over: Record<string, unknown> = {}) => ({
  id: 'user-1',
  name: 'Arjun Mehta',
  email: 'arjun.mehta@mail.example',
  role: 'Buyer',
  status: 'Active',
  lastActiveAt: new Date(Date.now() - 5 * MIN).toISOString(),
  createdAt: '2026-01-14T10:00:00.000Z',
  updatedAt: '2026-10-27T10:00:00.000Z',
  ...over,
});

interface PageApi {
  saveUser(draft: object): void;
  confirmDelete(): void;
  exportCsv(): void;
  adding: { (): boolean; set(value: boolean): void };
  editing: { (): unknown; set(value: unknown): void };
  deleting: { set(value: unknown): void };
  saving: { (): boolean };
  takenEmails: { (): string[] };
}

describe('User management page', () => {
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
  const listRequests = () => ctrl.match((r) => r.url === USERS_URL && r.method === 'GET');
  const params = (req: TestRequest) => req.request.params;
  const rows = (el: HTMLElement) => Array.from(el.querySelectorAll('tbody tr'));

  function answerReload(users: object[] = [user()]) {
    listRequests().forEach((r) => r.flush(pagedBody(users)));
    ctrl.expectOne(STATS_URL).flush(statsBody());
  }

  async function openPage(users: object[] = [user()], total = users.length) {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/user-management');
    await settle(harness);
    const page = harness.fixture.debugElement.query(By.directive(Users))
      .componentInstance as PageApi;
    ctrl.expectOne((r) => r.url === USERS_URL).flush(pagedBody(users, total));
    ctrl.expectOne(STATS_URL).flush(statsBody());
    await settle(harness);
    return { harness, page, el: harness.routeNativeElement as HTMLElement };
  }

  describe('loading', () => {
    it('shows each user with readable dates: when they joined, and how long ago they were active', async () => {
      const { el } = await openPage([
        user(),
        user({
          id: 'u2',
          name: 'Sara Khan',
          status: 'Suspended',
          lastActiveAt: new Date(Date.now() - 3 * 86_400_000).toISOString(),
        }),
      ]);

      expect(rows(el)).toHaveLength(2);
      const first = rows(el)[0]?.textContent;
      expect(first).toContain('Arjun Mehta');
      expect(first).toContain('arjun.mehta@mail.example');
      expect(first).toContain('Buyer');
      expect(first).toContain('14 Jan 2026'); // Joined: an ISO date, shown readably
      expect(first).toContain('5 min ago'); // Last active: relative
      expect(rows(el)[1]?.textContent).toContain('3 days ago');
      expect(el.querySelectorAll('app-stat-card')).toHaveLength(4);
    });

    it('shows the exact time when hovering "last active"', async () => {
      const { el } = await openPage();
      const cell = rows(el)[0]?.querySelectorAll('td')[4]?.querySelector('span') as HTMLElement;
      expect(cell.getAttribute('title')).toBeTruthy();
    });

    it('offers the four statuses as filters, and asks for the first page of eight', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/user-management');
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
      expect(chips).toEqual(['All', 'Active', 'Pending', 'Inactive', 'Suspended']);
    });

    it('reports a failed load instead of failing silently', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/user-management');
      await settle(harness);

      listRequests()[0]?.flush(errorBody('INTERNAL_ERROR', 'Something went wrong', 500), {
        status: 500,
        statusText: 'Server Error',
      });
      ctrl.expectOne(STATS_URL).flush(statsBody());
      await settle(harness);

      expect(toasts().some((t) => t.type === 'error' && t.title === 'Users')).toBe(true);
    });
  });

  describe('search, filter and Refresh', () => {
    const refreshButton = (el: HTMLElement) =>
      Array.from(el.querySelectorAll('app-page-toolbar button')).find((b) =>
        b.textContent?.includes('Refresh'),
      ) as HTMLButtonElement;

    it('searches after a pause and filters by status on the server', async () => {
      const { harness, el } = await openPage();

      const box = el.querySelector('app-data-table input[type=search]') as HTMLInputElement;
      box.value = 'arjun';
      box.dispatchEvent(new Event('input'));
      await pause(350);
      await settle(harness);
      const [search] = listRequests();
      expect(params(search as TestRequest).get('q')).toBe('arjun');
      search?.flush(pagedBody([user()]));
      await settle(harness);

      (
        Array.from(el.querySelectorAll('app-segmented button')).find(
          (b) => b.textContent?.trim() === 'Suspended',
        ) as HTMLButtonElement
      ).click();
      await settle(harness);
      const [filter] = listRequests();
      expect(params(filter as TestRequest).get('status')).toBe('Suspended');
      expect(params(filter as TestRequest).get('q')).toBe('arjun');
      filter?.flush(pagedBody([]));
    });

    it('Refresh clears the search and filter and fetches the list and the cards again', async () => {
      const { harness, el } = await openPage();
      const box = el.querySelector('app-data-table input[type=search]') as HTMLInputElement;
      box.value = 'zzz';
      box.dispatchEvent(new Event('input'));
      await pause(350);
      await settle(harness);
      listRequests()[0]?.flush(pagedBody([]));
      await settle(harness);

      refreshButton(el).click();
      await settle(harness);

      const last = listRequests().at(-1) as TestRequest;
      expect(params(last).has('q')).toBe(false);
      expect(box.value).toBe('');
      ctrl.expectOne(STATS_URL).flush(statsBody());
      last.flush(pagedBody([user()]));
    });
  });

  describe('adding and editing', () => {
    const draft = {
      name: 'Aarav Shah',
      email: 'aarav@mail.example',
      role: 'Buyer',
      status: 'Active',
    };

    it('adds a user: sends the draft, confirms, closes the form and reloads', async () => {
      const { harness, page } = await openPage();
      page.adding.set(true);
      page.saveUser(draft);
      expect(page.saving()).toBe(true);

      const post = ctrl.expectOne((r) => r.url === USERS_URL && r.method === 'POST');
      expect(post.request.body).toEqual(draft);
      post.flush(successBody(user({ id: 'new', ...draft }), 'User created successfully'), {
        status: 201,
        statusText: 'Created',
      });
      await settle(harness);

      expect(page.saving()).toBe(false);
      expect(page.adding()).toBe(false);
      expect(
        toasts().some(
          (t) => t.title === 'User added' && t.text.includes('Aarav Shah was added as a buyer'),
        ),
      ).toBe(true);
      answerReload();
    });

    it('marks the email field, without a toast, when the server says it is already registered', async () => {
      const { harness, page } = await openPage();
      page.adding.set(true);
      page.saveUser(draft);

      ctrl
        .expectOne((r) => r.method === 'POST')
        .flush(
          errorBody('CONFLICT', 'email already exists', 409, [
            { path: 'email', message: 'Must be unique' },
          ]),
          { status: 409, statusText: 'Conflict' },
        );
      await settle(harness);

      expect(page.takenEmails()).toEqual(['aarav@mail.example']);
      expect(page.adding()).toBe(true); // the form stays open
      expect(page.saving()).toBe(false);
      expect(toasts().some((t) => t.type === 'error')).toBe(false);
    });

    it('explains any other refusal in a toast and keeps the form open', async () => {
      const { harness, page } = await openPage();
      page.adding.set(true);
      page.saveUser({ ...draft, name: 'x'.repeat(200) });

      ctrl
        .expectOne((r) => r.method === 'POST')
        .flush(
          errorBody('VALIDATION_ERROR', 'Request validation failed', 422, [
            { path: 'body.name', message: 'Too big' },
          ]),
          { status: 422, statusText: 'Unprocessable' },
        );
      await settle(harness);

      expect(toasts().find((t) => t.type === 'error')?.text).toContain('name: Too big');
      expect(page.adding()).toBe(true);
    });

    it('sends only the fields that changed when editing', async () => {
      const { harness, page } = await openPage();
      page.editing.set(user());
      page.saveUser({
        name: 'Arjun Mehta',
        email: 'ARJUN.MEHTA@mail.example',
        role: 'Dealer',
        status: 'Active',
      });

      const patch = ctrl.expectOne((r) => r.method === 'PATCH');
      expect(patch.request.url).toBe(`${USERS_URL}/user-1`);
      expect(patch.request.body).toEqual({ role: 'Dealer' }); // the email differs only in case
      patch.flush(successBody(user({ role: 'Dealer' })));
      await settle(harness);

      expect(toasts().some((t) => t.title === 'User updated')).toBe(true);
      answerReload();
    });

    it('sends nothing, and just closes, when an edit changed nothing', async () => {
      const { page } = await openPage();
      page.editing.set(user());
      page.saveUser({
        name: 'Arjun Mehta',
        email: 'arjun.mehta@mail.example',
        role: 'Buyer',
        status: 'Active',
      });

      ctrl.expectNone((r) => r.method === 'PATCH');
      expect(page.editing()).toBeNull();
    });
  });

  describe('deleting', () => {
    it('deletes after confirmation and reloads', async () => {
      const { harness, page } = await openPage();
      page.deleting.set(user());
      page.confirmDelete();

      const del = ctrl.expectOne((r) => r.method === 'DELETE');
      expect(del.request.url).toBe(`${USERS_URL}/user-1`);
      del.flush(successBody(null, 'User deleted successfully'));
      await settle(harness);

      expect(toasts().some((t) => t.title === 'User deleted')).toBe(true);
      answerReload([]);
    });

    it('shows the server’s reason when a user cannot be deleted', async () => {
      const { harness, page } = await openPage();
      page.deleting.set(user());
      page.confirmDelete();

      ctrl
        .expectOne((r) => r.method === 'DELETE')
        .flush(
          errorBody(
            'CONFLICT',
            'This user has orders and cannot be deleted. Mark them as Inactive instead.',
            409,
          ),
          { status: 409, statusText: 'Conflict' },
        );
      await settle(harness);

      expect(toasts().some((t) => t.text.includes('has orders and cannot be deleted'))).toBe(true);
    });
  });

  describe('exporting', () => {
    it('saves every user as a CSV, with dates written out', async () => {
      const { harness, page } = await openPage();
      const saved: Blob[] = [];
      URL.createObjectURL = ((blob: Blob) => (saved.push(blob), 'blob:test')) as never;
      URL.revokeObjectURL = (() => undefined) as never;
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

      page.exportCsv();
      ctrl
        .expectOne(
          (r) =>
            r.url === USERS_URL && r.params.get('page') === '1' && r.params.get('limit') === '100',
        )
        .flush(pagedBody([user()], 150, 1, 100));
      ctrl
        .expectOne((r) => r.url === USERS_URL && r.params.get('page') === '2')
        .flush(
          pagedBody(
            [user({ id: 'u2', name: 'Sara Khan', lastActiveAt: '2026-10-20T10:00:00.000Z' })],
            150,
            2,
            100,
          ),
        );
      await settle(harness);

      const text = await saved[0]?.text();
      expect(text).toContain('User,Email,Role,Status,Joined,Last active');
      expect(text).toContain('Arjun Mehta,arjun.mehta@mail.example,Buyer,Active,14 Jan 2026,');
      expect(text).toContain('Sara Khan');
      expect(text).toContain('20 Oct 2026'); // "last active" is a date in a file, not "7 days ago"
      expect(toasts().some((t) => t.title === 'Users exported')).toBe(true);
    });
  });
});
