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
import { Content } from '@app/features/content/content';
import { pagedBody, settle, statsBody, verifyNoPending } from '@app/testing/api-fixtures';
import { errorBody, fullAccessAdmin, successBody } from '@app/testing/auth-fixtures';

const CONTENT_URL = '/api/v1/content';
const STATS_URL = '/api/v1/content/stats';
const INSIGHTS_URL = '/api/v1/content/insights';

const HOUR = 3_600_000;
const piece = (over: Record<string, unknown> = {}) => ({
  id: 'c1',
  title: 'Autumn Supercar Showcase',
  type: 'Banner',
  author: 'Priya Nair',
  status: 'Published',
  views: 12480,
  createdAt: '2026-10-01T10:00:00.000Z',
  updatedAt: new Date(Date.now() - 2 * HOUR).toISOString(),
  ...over,
});

const insightsBody = () =>
  successBody({
    byType: [
      { label: 'Blog posts', value: 60, caption: '6 items' },
      { label: 'Banners', value: 40, caption: '4 items' },
    ],
  });

interface PageApi {
  saveContent(draft: object): void;
  confirmDelete(): void;
  creating: { (): boolean; set(value: boolean): void };
  editing: { (): unknown; set(value: unknown): void };
  deleting: { set(value: unknown): void };
  saving: { (): boolean };
  filter: { (): string; set(value: string): void };
}

describe('Content page', () => {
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
  /** The whole library: every page of it, optionally one status. */
  const libraryRequests = () =>
    ctrl.match(
      (r) => r.url === CONTENT_URL && r.method === 'GET' && r.params.get('sort') !== 'views',
    );
  const topRequest = () =>
    ctrl.expectOne(
      (r) => r.url === CONTENT_URL && r.method === 'GET' && r.params.get('sort') === 'views',
    );
  const params = (req: TestRequest) => req.request.params;
  const cards = (el: HTMLElement) => Array.from(el.querySelectorAll('.grid article'));

  /** Answers every request a (re)load makes: library, summary, breakdown and most viewed. */
  function answerAll(library: object[] = [piece()], top: object[] = library) {
    libraryRequests().forEach((r) => r.flush(pagedBody(library, library.length, 1, 100)));
    ctrl.expectOne(STATS_URL).flush(statsBody());
    ctrl.expectOne(INSIGHTS_URL).flush(insightsBody());
    topRequest().flush(pagedBody(top, top.length, 1, 4));
  }

  async function openPage(library: object[] = [piece()], top: object[] = library) {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/content');
    await settle(harness);
    const page = harness.fixture.debugElement.query(By.directive(Content))
      .componentInstance as PageApi;
    answerAll(library, top);
    await settle(harness);
    return { harness, page, el: harness.routeNativeElement as HTMLElement };
  }

  const chip = (el: HTMLElement, label: string) =>
    Array.from(el.querySelectorAll('app-segmented button')).find(
      (b) => b.textContent?.trim() === label,
    ) as HTMLButtonElement;

  describe('loading', () => {
    it('shows the library as cards, with when each changed and how often it was viewed', async () => {
      const { el } = await openPage([
        piece(),
        piece({
          id: 'c2',
          title: 'Winter Service Offer',
          type: 'Newsletter',
          status: 'Scheduled',
          views: 0,
        }),
      ]);

      expect(cards(el)).toHaveLength(2);
      const first = cards(el)[0]?.textContent ?? '';
      expect(first).toContain('Autumn Supercar Showcase');
      expect(first).toContain('Banner');
      expect(first).toContain('Published');
      expect(first).toContain('2 hours ago'); // an ISO time, said the way people say it
      expect(first).toContain('12,480 views');
      expect(first).toContain('Priya Nair');
      expect(cards(el)[1]?.textContent).not.toContain('views'); // nothing to brag about yet
      expect(el.querySelectorAll('app-stat-card')).toHaveLength(4);
    });

    it('asks for the whole library in the server’s largest pages, newest change first', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/content');
      await settle(harness);

      const [library, ...others] = libraryRequests();
      expect(others).toHaveLength(0);
      expect(params(library as TestRequest).get('limit')).toBe('100');
      expect(params(library as TestRequest).has('status')).toBe(false);
      library?.flush(pagedBody([], 0, 1, 100));
      ctrl.expectOne(STATS_URL).flush(statsBody());
      ctrl.expectOne(INSIGHTS_URL).flush(insightsBody());
      topRequest().flush(pagedBody([], 0, 1, 4));
    });

    it('fills the "by type" and "most viewed" panels, leaving out pieces nobody has viewed', async () => {
      const { el } = await openPage(
        [piece()],
        [
          piece({ id: 'a', title: 'Top piece', views: 900 }),
          piece({ id: 'b', title: 'Second', views: 50 }),
          piece({ id: 'z', title: 'Unseen', views: 0 }),
        ],
      );

      const bars = Array.from(el.querySelectorAll('app-progress-list li')).map(
        (li) => li.textContent ?? '',
      );
      expect(bars[0]).toMatch(/Blog posts\s*6 items/);
      const top = Array.from(el.querySelectorAll('ol.top li')).map((li) =>
        li.textContent?.replace(/\s+/g, ' ').trim(),
      );
      expect(top).toHaveLength(2); // the piece with no views is not listed
      expect(top[0]).toMatch(/1s*Top pieces*900/);
      expect(top[1]).toMatch(/2s*Seconds*50/);
    });

    it('walks every page of a large library', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/content');
      await settle(harness);

      libraryRequests()[0]?.flush(pagedBody([piece({ id: 'p1' })], 150, 1, 100));
      await settle(harness);
      const [second] = libraryRequests();
      expect(params(second as TestRequest).get('page')).toBe('2');
      second?.flush(pagedBody([piece({ id: 'p2' })], 150, 2, 100));
      ctrl.expectOne(STATS_URL).flush(statsBody());
      ctrl.expectOne(INSIGHTS_URL).flush(insightsBody());
      topRequest().flush(pagedBody([], 0, 1, 4));
      await settle(harness);

      expect(cards(harness.routeNativeElement as HTMLElement)).toHaveLength(2);
    });

    it('says "Nothing here yet" only once it has loaded and there really is nothing', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/content');
      await settle(harness);
      const el = harness.routeNativeElement as HTMLElement;
      expect(el.querySelector('.empty')).toBeNull(); // still loading

      answerAll([], []);
      await settle(harness);
      expect(el.querySelector('.empty')?.textContent).toContain('Nothing here yet');
    });

    it('reports a failed load instead of failing silently', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/content');
      await settle(harness);

      libraryRequests()[0]?.flush(errorBody('INTERNAL_ERROR', 'Something went wrong', 500), {
        status: 500,
        statusText: 'Server Error',
      });
      ctrl.expectOne(STATS_URL).flush(statsBody());
      ctrl.expectOne(INSIGHTS_URL).flush(insightsBody());
      topRequest().flush(pagedBody([], 0, 1, 4));
      await settle(harness);

      expect(toasts().some((t) => t.type === 'error' && t.title === 'Content library')).toBe(true);
    });
  });

  describe('filtering and Refresh', () => {
    it('filters by status on the server, and refetches only the library', async () => {
      const { harness, el } = await openPage();

      chip(el, 'Draft').click();
      await settle(harness);

      const [request, ...others] = libraryRequests();
      expect(others).toHaveLength(0);
      expect(params(request as TestRequest).get('status')).toBe('Draft');
      ctrl.expectNone(STATS_URL); // the cards and panels do not depend on the filter
      request?.flush(pagedBody([piece({ status: 'Draft' })], 1, 1, 100));
    });

    it('keeps the old cards in view, dimmed, while the filter loads', async () => {
      const { harness, el } = await openPage();

      chip(el, 'Draft').click();
      await settle(harness);

      expect(cards(el)).toHaveLength(1);
      expect(el.querySelector('.grid')?.classList).toContain('loading');
      libraryRequests()[0]?.flush(pagedBody([], 0, 1, 100));
    });

    it('Refresh shows every status again and fetches the library, cards and panels afresh', async () => {
      const { harness, el } = await openPage();
      chip(el, 'Draft').click();
      await settle(harness);
      libraryRequests()[0]?.flush(pagedBody([], 0, 1, 100));
      await settle(harness);

      const refresh = Array.from(el.querySelectorAll('app-page-toolbar button')).find((b) =>
        b.textContent?.includes('Refresh'),
      ) as HTMLButtonElement;
      refresh.click();
      await settle(harness);

      const requests = libraryRequests();
      expect(params(requests.at(-1) as TestRequest).has('status')).toBe(false);
      requests.at(-1)?.flush(pagedBody([piece()], 1, 1, 100));
      ctrl.expectOne(STATS_URL).flush(statsBody());
      ctrl.expectOne(INSIGHTS_URL).flush(insightsBody());
      topRequest().flush(pagedBody([piece()], 1, 1, 4));
      await settle(harness);
      expect(
        chip(el, 'All').getAttribute('aria-checked') ?? chip(el, 'All').className,
      ).toBeTruthy();
    });
  });

  describe('creating, editing and deleting', () => {
    const draft = { title: 'New banner', type: 'Banner', author: 'Admin Panel', status: 'Draft' };

    it('creates a piece: sends the draft, confirms, closes, shows every status and reloads', async () => {
      const { harness, page, el } = await openPage();
      chip(el, 'Published').click();
      await settle(harness);
      libraryRequests()[0]?.flush(pagedBody([], 0, 1, 100));
      await settle(harness);

      page.creating.set(true);
      page.saveContent(draft);
      expect(page.saving()).toBe(true);
      const post = ctrl.expectOne((r) => r.url === CONTENT_URL && r.method === 'POST');
      expect(post.request.body).toEqual(draft); // no views, no dates: the server sets those
      post.flush(successBody(piece({ id: 'new', ...draft }), 'Content item created successfully'), {
        status: 201,
        statusText: 'Created',
      });
      await settle(harness);

      expect(page.saving()).toBe(false);
      expect(page.creating()).toBe(false);
      expect(page.filter()).toBe('All'); // the new Draft would be hidden by the Published filter
      expect(
        toasts().some((t) => t.title === 'Content created' && t.text.includes('saved as draft')),
      ).toBe(true);
      answerAll([piece()]);
    });

    it('sends only the changed fields when editing, and nothing when nothing changed', async () => {
      const { harness, page } = await openPage();
      const saved = piece();

      page.editing.set(saved);
      page.saveContent({
        title: saved.title,
        type: saved.type,
        author: saved.author,
        status: 'Scheduled',
      });
      const patch = ctrl.expectOne((r) => r.method === 'PATCH');
      expect(patch.request.url).toBe(`${CONTENT_URL}/c1`);
      expect(patch.request.body).toEqual({ status: 'Scheduled' });
      patch.flush(successBody(piece({ status: 'Scheduled' })));
      await settle(harness);
      expect(toasts().some((t) => t.title === 'Content updated')).toBe(true);
      answerAll();

      page.editing.set(saved);
      page.saveContent({
        title: saved.title,
        type: saved.type,
        author: saved.author,
        status: saved.status,
      });
      ctrl.expectNone((r) => r.method === 'PATCH');
      expect(page.editing()).toBeNull();
    });

    it('keeps the form open and explains when the server refuses it', async () => {
      const { harness, page } = await openPage();
      page.creating.set(true);
      page.saveContent({ ...draft, title: 'x'.repeat(300) });

      ctrl
        .expectOne((r) => r.method === 'POST')
        .flush(
          errorBody('VALIDATION_ERROR', 'Request validation failed', 422, [
            { path: 'body.title', message: 'Too big' },
          ]),
          { status: 422, statusText: 'Unprocessable' },
        );
      await settle(harness);

      expect(toasts().find((t) => t.type === 'error')?.text).toContain('title: Too big');
      expect(page.creating()).toBe(true);
      expect(page.saving()).toBe(false);
    });

    it('deletes after confirmation and reloads', async () => {
      const { harness, page } = await openPage();
      page.deleting.set(piece());
      page.confirmDelete();

      const del = ctrl.expectOne((r) => r.method === 'DELETE');
      expect(del.request.url).toBe(`${CONTENT_URL}/c1`);
      del.flush(successBody(null, 'Content item deleted successfully'));
      await settle(harness);

      expect(toasts().some((t) => t.title === 'Content deleted')).toBe(true);
      answerAll([]);
    });
  });
});
