import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '@app/app.routes';
import { authInterceptor } from '@app/core/auth/auth.interceptor';
import { AuthService } from '@app/core/auth/auth.service';
import { ToastService } from '@app/core/services/toast';
import { pause, settle } from '@app/testing/api-fixtures';
import { accessMap, errorBody, fullAccessAdmin, successBody } from '@app/testing/auth-fixtures';

const SEARCH_URL = '/api/v1/search';
const NOTIFICATIONS_URL = '/api/v1/notifications';

const note = (id: string, read = false) => ({
  id,
  icon: 'orders',
  title: `Note ${id}`,
  text: 'Something happened.',
  createdAt: new Date(Date.now() - 60_000).toISOString(),
  read,
});

describe('Header', () => {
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

  /** Opens a page inside the shell (the dashboard) and answers the bell's first request. */
  async function openShell(notes: object[] = []) {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/dashboard');
    await settle(harness);
    ctrl
      .expectOne((r) => r.url === NOTIFICATIONS_URL)
      .flush(successBody(notes, 'OK', { unread: notes.filter((n) => !(n as { read: boolean }).read).length }));
    await settle(harness);
    return { harness, el: harness.routeNativeElement as HTMLElement };
  }

  const searchBox = (el: HTMLElement) =>
    el.querySelector('app-header input[type=search]') as HTMLInputElement;

  async function typeInSearch(harness: RouterTestingHarness, el: HTMLElement, text: string) {
    searchBox(el).value = text;
    searchBox(el).dispatchEvent(new Event('input'));
    await settle(harness);
  }

  const resultTitles = (el: HTMLElement) =>
    Array.from(el.querySelectorAll('app-header .result .n-title')).map((t) => t.textContent?.trim());

  describe('search', () => {
    it('offers matching pages at once, and the server’s records once typing has paused', async () => {
      const { harness, el } = await openShell();
      await typeInSearch(harness, el, 'sup');

      expect(resultTitles(el)).toEqual(['Support']); // no wait needed for pages
      expect(el.querySelector('app-header .results')?.textContent).not.toContain('Searching');
      await pause(300);
      await settle(harness);

      const request = ctrl.expectOne((r) => r.url === SEARCH_URL);
      expect(request.request.params.get('q')).toBe('sup');
      request.flush(
        successBody([
          { kind: 'User', id: 'u1', title: 'Supriya Rao', subtitle: 'supriya@mail.example · Buyer', query: 'Supriya Rao' },
        ]),
      );
      await settle(harness);

      expect(resultTitles(el)).toEqual(['Support', 'Supriya Rao']);
    });

    it('says it is searching until the answer arrives', async () => {
      const { harness, el } = await openShell();
      await typeInSearch(harness, el, 'zzzz');
      await pause(300);
      await settle(harness);

      expect(el.querySelector('app-header .results')?.textContent).toContain('Searching');
      ctrl.expectOne((r) => r.url === SEARCH_URL).flush(successBody([]));
      await settle(harness);
      expect(el.querySelector('app-header .results')?.textContent).toContain('No results for “zzzz”');
    });

    it('does not ask the server for a single character', async () => {
      const { harness, el } = await openShell();
      await typeInSearch(harness, el, 's');
      await pause(300);
      await settle(harness);

      ctrl.expectNone((r) => r.url === SEARCH_URL);
    });

    it('searches once for what was typed, not for every keystroke', async () => {
      const { harness, el } = await openShell();
      for (const text of ['sa', 'sar', 'sara']) {
        await typeInSearch(harness, el, text);
      }
      await pause(300);
      await settle(harness);

      const requests = ctrl.match((r) => r.url === SEARCH_URL);
      expect(requests).toHaveLength(1);
      expect(requests[0]?.request.params.get('q')).toBe('sara');
      requests[0]?.flush(successBody([]));
    });

    it('opens a record’s page with its search box filled in', async () => {
      const { harness, el } = await openShell();
      await typeInSearch(harness, el, 'khan');
      await pause(300);
      await settle(harness);
      ctrl.expectOne((r) => r.url === SEARCH_URL).flush(
        successBody([
          { kind: 'User', id: 'u1', title: 'Sara Khan', subtitle: 'sara@mail.example · Buyer', query: 'Sara Khan' },
        ]),
      );
      await settle(harness);

      (el.querySelector('app-header .result') as HTMLButtonElement).click();
      await pause(100); // the page loads on demand
      await settle(harness);

      expect(TestBed.inject(Router).url).toBe('/user-management?q=Sara%20Khan');
      // The page it opened asks for its own data; nobody answers it here.
      ctrl.match(() => true);
    });

    it('still offers pages, without a complaint, when the server search fails', async () => {
      const { harness, el } = await openShell();
      await typeInSearch(harness, el, 'dash');
      await pause(300);
      await settle(harness);

      ctrl
        .expectOne((r) => r.url === SEARCH_URL)
        .flush(errorBody('INTERNAL_ERROR', 'Something went wrong', 500), {
          status: 500,
          statusText: 'Server Error',
        });
      await settle(harness);

      expect(resultTitles(el)).toEqual(['Dashboard']);
      expect(TestBed.inject(ToastService).messages()).toHaveLength(0);
    });

    it('does not offer pages the role may not open', async () => {
      TestBed.inject(AuthService).adopt({
        accessToken: 't',
        admin: fullAccessAdmin({ access: accessMap('full', { support: 'none' }) }),
      });
      const { harness, el } = await openShell();
      await typeInSearch(harness, el, 'sup');

      expect(resultTitles(el)).toEqual([]);
    });
  });

  describe('notifications', () => {
    it('lists the newest first with the unread count on the bell', async () => {
      const { harness, el } = await openShell([note('1'), note('2', true)]);

      expect(el.querySelector('.bell .count')?.textContent?.trim()).toBe('1');
      (el.querySelector('.bell') as HTMLButtonElement).click();
      harness.detectChanges();
      expect(el.querySelectorAll('.notifications li')).toHaveLength(2);
      expect(el.querySelectorAll('.notifications .unread')).toHaveLength(1);
    });

    it('marks one as read when it is clicked, on screen at once and then on the server', async () => {
      const { harness, el } = await openShell([note('1'), note('2')]);
      (el.querySelector('.bell') as HTMLButtonElement).click();
      harness.detectChanges();

      (el.querySelector('.notifications .notification') as HTMLButtonElement).click();
      harness.detectChanges();
      expect(el.querySelector('.bell .count')?.textContent?.trim()).toBe('1');

      const patch = ctrl.expectOne((r) => r.method === 'PATCH');
      expect(patch.request.url).toBe(`${NOTIFICATIONS_URL}/1/read`);
      patch.flush(successBody(null));
    });

    it('reads the list again when the server refuses to mark one as read', async () => {
      const { harness, el } = await openShell([note('1')]);
      (el.querySelector('.bell') as HTMLButtonElement).click();
      harness.detectChanges();
      (el.querySelector('.notifications .notification') as HTMLButtonElement).click();

      ctrl
        .expectOne((r) => r.method === 'PATCH')
        .flush(errorBody('INTERNAL_ERROR', 'Something went wrong', 500), {
          status: 500,
          statusText: 'Server Error',
        });
      await settle(harness);

      ctrl.expectOne((r) => r.url === NOTIFICATIONS_URL && r.method === 'GET').flush(
        successBody([note('1')], 'OK', { unread: 1 }),
      );
      await settle(harness);
      expect(el.querySelector('.bell .count')?.textContent?.trim()).toBe('1');
    });

    it('says everything is read when there is nothing to show', async () => {
      const { harness, el } = await openShell([]);
      (el.querySelector('.bell') as HTMLButtonElement).click();
      harness.detectChanges();

      expect(el.querySelector('.notifications')?.textContent).toContain('all caught up');
    });
  });
});
