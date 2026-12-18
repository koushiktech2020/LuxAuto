import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '@app/app.routes';
import { authInterceptor } from '@app/core/auth/auth.interceptor';
import { AuthService } from '@app/core/auth/auth.service';
import { ToastService } from '@app/core/services/toast';
import { Crm } from '@app/features/crm/crm';
import { pagedBody, settle, statsBody, verifyNoPending } from '@app/testing/api-fixtures';
import { errorBody, fullAccessAdmin, successBody } from '@app/testing/auth-fixtures';

const BOARD_URL = '/api/v1/crm/board';
const STATS_URL = '/api/v1/crm/stats';
const LEADS_URL = '/api/v1/crm/leads';
const ORDER_URL = '/api/v1/crm/stages/order';
const CARS_URL = '/api/v1/cars';

const lead = (
  id: string,
  stageId: string,
  position: number,
  over: Record<string, unknown> = {},
) => ({
  id,
  name: `Lead ${id}`,
  car: 'Ferrari Roma',
  value: 100000,
  note: 'Enquired via website',
  stageId,
  position,
  won: stageId === 's3',
  createdAt: '2026-10-01T10:00:00.000Z',
  updatedAt: '2026-10-01T10:00:00.000Z',
  ...over,
});

/** Three columns: two leads in "New lead", one in "Contacted", the won column empty. */
const boardBody = () =>
  successBody([
    {
      id: 's1',
      name: 'New lead',
      tone: 'info',
      kind: 'open',
      order: 0,
      total: 300000,
      leads: [
        lead('l1', 's1', 0, { name: 'Aarav Shah', value: 100000 }),
        lead('l2', 's1', 1, { name: 'Meera Iyer', value: 200000 }),
      ],
    },
    {
      id: 's2',
      name: 'Contacted',
      tone: 'accent',
      kind: 'open',
      order: 1,
      total: 50000,
      leads: [lead('l3', 's2', 0, { name: 'Rohan Das', value: 50000 })],
    },
    { id: 's3', name: 'Closed won', tone: 'success', kind: 'won', order: 2, total: 0, leads: [] },
  ]);

interface Entry {
  stage: string;
  lead: { id: string; name: string };
}

interface PageApi {
  moveLead(entry: Entry, target: { stage: string; index: number }): void;
  moveStage(stage: string, index: number): void;
  saveLead(draft: object): void;
  confirmDelete(): void;
  openNew(): void;
  openEdit(entry: Entry): void;
  entries(): Entry[];
  order(): string[];
  adding: { (): boolean };
  editing: { (): unknown };
  deleting: { set(value: unknown): void };
  saving: { (): boolean };
}

describe('CRM page', () => {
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

  async function openPage() {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/crm');
    await settle(harness);
    const page = harness.fixture.debugElement.query(By.directive(Crm)).componentInstance as PageApi;
    ctrl.expectOne(BOARD_URL).flush(boardBody());
    ctrl.expectOne(STATS_URL).flush(statsBody());
    await settle(harness);
    return { harness, page, el: harness.routeNativeElement as HTMLElement };
  }

  const entry = (page: PageApi, id: string) =>
    page.entries().find((e) => e.lead.id === id) as Entry;

  /** What each column shows, as "name: card, card" (a card is the lead's name). */
  const columns = (el: HTMLElement) =>
    Array.from(el.querySelectorAll('.column')).map(
      (column) =>
        `${column.querySelector('h3')?.textContent?.trim()}: ${Array.from(
          column.querySelectorAll('li.lead .name'),
        )
          .map((n) => n.textContent?.trim())
          .join(', ')}`,
    );

  const reloadAll = () => {
    ctrl.expectOne(BOARD_URL).flush(boardBody());
    ctrl.expectOne(STATS_URL).flush(statsBody());
  };

  describe('loading', () => {
    it('draws the columns and cards from the API, with each column’s total', async () => {
      const { el } = await openPage();

      expect(columns(el)).toEqual([
        'New lead: Aarav Shah, Meera Iyer',
        'Contacted: Rohan Das',
        'Closed won: ',
      ]);
      const totals = Array.from(el.querySelectorAll('.column .total')).map((t) =>
        t.textContent?.trim(),
      );
      expect(totals).toEqual(['$300,000', '$50,000', '$0']);
      expect(el.querySelectorAll('app-stat-card')).toHaveLength(4);
    });

    it('does not fetch car suggestions until the form is opened', async () => {
      await openPage();
      ctrl.expectNone((r) => r.url === CARS_URL);
    });

    it('reports a failed load instead of failing silently', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/crm');
      await settle(harness);
      ctrl.expectOne(BOARD_URL).flush(errorBody('INTERNAL_ERROR', 'Something went wrong', 500), {
        status: 500,
        statusText: 'Server Error',
      });
      ctrl.expectOne(STATS_URL).flush(statsBody());
      await settle(harness);

      expect(toasts().some((t) => t.type === 'error' && t.title === 'Pipeline')).toBe(true);
    });
  });

  describe('dragging a card', () => {
    it('moves it on screen at once, saves the exact place, then refreshes only the numbers', async () => {
      const { harness, page, el } = await openPage();

      page.moveLead(entry(page, 'l2'), { stage: 'Contacted', index: 0 });
      await settle(harness);
      // Already there, before the server has answered.
      expect(columns(el)).toEqual([
        'New lead: Aarav Shah',
        'Contacted: Meera Iyer, Rohan Das',
        'Closed won: ',
      ]);

      const patch = ctrl.expectOne((r) => r.method === 'PATCH');
      expect(patch.request.url).toBe(`${LEADS_URL}/l2/move`);
      expect(patch.request.body).toEqual({ stageId: 's2', index: 0 });
      patch.flush(successBody(lead('l2', 's2', 0)));
      await settle(harness);

      expect(toasts().some((t) => t.title === 'Lead moved' && t.text.includes('Contacted'))).toBe(
        true,
      );
      ctrl.expectOne(STATS_URL).flush(statsBody()); // conversion and pipeline value changed
      ctrl.expectNone(BOARD_URL); // but the board is exactly as the user left it
      expect(columns(el)[1]).toBe('Contacted: Meera Iyer, Rohan Das');
    });

    it('saves a new place in the same column without announcing a move', async () => {
      const { harness, page, el } = await openPage();

      page.moveLead(entry(page, 'l1'), { stage: 'New lead', index: 1 });
      await settle(harness);
      expect(columns(el)[0]).toBe('New lead: Meera Iyer, Aarav Shah');

      const patch = ctrl.expectOne((r) => r.method === 'PATCH');
      expect(patch.request.body).toEqual({ stageId: 's1', index: 1 });
      patch.flush(successBody(lead('l1', 's1', 1)));
      await settle(harness);

      expect(toasts().some((t) => t.title === 'Lead moved')).toBe(false);
      ctrl.expectOne(STATS_URL).flush(statsBody());
    });

    it('sends nothing when a card is dropped where it already was', async () => {
      const { page } = await openPage();
      page.moveLead(entry(page, 'l1'), { stage: 'New lead', index: 0 });
      ctrl.expectNone((r) => r.method === 'PATCH');
    });

    it('puts the card back, and says why, when the server refuses the move', async () => {
      const { harness, page, el } = await openPage();

      page.moveLead(entry(page, 'l2'), { stage: 'Closed won', index: 0 });
      await settle(harness);
      expect(columns(el)[2]).toBe('Closed won: Meera Iyer');

      ctrl
        .expectOne((r) => r.method === 'PATCH')
        .flush(errorBody('NOT_FOUND', 'Lead not found', 404), {
          status: 404,
          statusText: 'Not Found',
        });
      await settle(harness);
      expect(toasts().some((t) => t.type === 'error' && t.title === 'Lead not moved')).toBe(true);

      // The board is fetched again, so the screen shows what is really stored.
      reloadAll();
      await settle(harness);
      expect(columns(el)).toEqual([
        'New lead: Aarav Shah, Meera Iyer',
        'Contacted: Rohan Das',
        'Closed won: ',
      ]);
    });
  });

  describe('dragging a column', () => {
    it('reorders on screen at once and saves the new order of every column', async () => {
      const { harness, page, el } = await openPage();

      page.moveStage('Closed won', 0);
      await settle(harness);
      expect(columns(el).map((c) => c.split(':')[0])).toEqual([
        'Closed won',
        'New lead',
        'Contacted',
      ]);

      const put = ctrl.expectOne((r) => r.method === 'PUT');
      expect(put.request.url).toBe(ORDER_URL);
      expect(put.request.body).toEqual({ stageIds: ['s3', 's1', 's2'] }); // ids, not names
      put.flush(successBody([]));
      await settle(harness);
      expect(page.order()).toEqual(['Closed won', 'New lead', 'Contacted']);
    });

    it('goes back to the saved order when the server refuses it', async () => {
      const { harness, page, el } = await openPage();

      page.moveStage('Contacted', 2);
      ctrl
        .expectOne((r) => r.method === 'PUT')
        .flush(errorBody('VALIDATION_ERROR', 'Request validation failed', 422), {
          status: 422,
          statusText: 'Unprocessable',
        });
      await settle(harness);
      expect(toasts().some((t) => t.type === 'error' && t.title === 'Pipeline')).toBe(true);

      reloadAll();
      await settle(harness);
      expect(columns(el).map((c) => c.split(':')[0])).toEqual([
        'New lead',
        'Contacted',
        'Closed won',
      ]);
    });
  });

  describe('adding, editing and deleting', () => {
    const draft = {
      name: 'Aarav Shah',
      car: 'Ferrari Roma',
      value: 258000,
      note: 'Enquired via website',
      stageId: 's1',
      followUpAt: null as string | null,
    };

    it('loads the car suggestions when the form opens', async () => {
      const { harness, page } = await openPage();
      page.openNew();
      await settle(harness);

      ctrl
        .expectOne((r) => r.url === CARS_URL && r.params.get('limit') === '100')
        .flush(
          pagedBody(
            [
              { id: 'c1', brand: 'Ferrari', name: 'Roma', price: 258000, status: 'Available' },
              { id: 'c2', brand: 'Bentley', name: 'Flying Spur', price: 214000, status: 'Sold' },
            ],
            2,
            1,
            100,
          ),
        );
      await settle(harness);

      expect(page.adding()).toBe(true);
    });

    it('adds a lead: sends the draft (no empty follow-up date), confirms, closes and reloads', async () => {
      const { harness, page } = await openPage();
      page.openNew();
      await settle(harness);
      ctrl.expectOne((r) => r.url === CARS_URL).flush(pagedBody([], 0, 1, 100));

      page.saveLead(draft);
      expect(page.saving()).toBe(true);
      const post = ctrl.expectOne((r) => r.url === LEADS_URL && r.method === 'POST');
      expect(post.request.body).toEqual({
        name: 'Aarav Shah',
        car: 'Ferrari Roma',
        value: 258000,
        note: 'Enquired via website',
        stageId: 's1',
      });
      post.flush(
        successBody(lead('new', 's1', -1, { name: 'Aarav Shah' }), 'Lead created successfully'),
        {
          status: 201,
          statusText: 'Created',
        },
      );
      await settle(harness);

      expect(page.saving()).toBe(false);
      expect(page.adding()).toBe(false);
      expect(toasts().some((t) => t.title === 'Lead added' && t.text.includes('“New lead”'))).toBe(
        true,
      );
      reloadAll();
    });

    it('sends the follow-up date when there is one', async () => {
      const { harness, page } = await openPage();
      page.openNew();
      await settle(harness);
      ctrl.expectOne((r) => r.url === CARS_URL).flush(pagedBody([], 0, 1, 100));

      page.saveLead({ ...draft, followUpAt: '2026-11-02T00:00:00.000Z' });
      const post = ctrl.expectOne((r) => r.method === 'POST');
      expect((post.request.body as { followUpAt: string }).followUpAt).toBe(
        '2026-11-02T00:00:00.000Z',
      );
      post.flush(successBody(lead('new', 's1', -1)), { status: 201, statusText: 'Created' });
      await settle(harness);
      reloadAll();
    });

    it('keeps the form open and explains when the server refuses it', async () => {
      const { harness, page } = await openPage();
      page.openNew();
      await settle(harness);
      ctrl.expectOne((r) => r.url === CARS_URL).flush(pagedBody([], 0, 1, 100));

      page.saveLead({ ...draft, stageId: 'gone' });
      ctrl
        .expectOne((r) => r.method === 'POST')
        .flush(
          errorBody('VALIDATION_ERROR', 'Request validation failed', 422, [
            { path: 'body.stageId', message: 'Stage not found' },
          ]),
          { status: 422, statusText: 'Unprocessable' },
        );
      await settle(harness);

      expect(toasts().find((t) => t.type === 'error')?.text).toContain('stageId: Stage not found');
      expect(page.adding()).toBe(true);
      expect(page.saving()).toBe(false);
    });

    it('sends only what changed when editing, including a move to another column', async () => {
      const { harness, page } = await openPage();
      const l1 = entry(page, 'l1');
      page.openEdit(l1);
      await settle(harness);
      ctrl.expectOne((r) => r.url === CARS_URL).flush(pagedBody([], 0, 1, 100));

      page.saveLead({
        ...draft,
        name: 'Aarav Shah',
        car: 'Ferrari Roma',
        value: 100000,
        note: 'Enquired via website',
        stageId: 's2',
      });
      const patch = ctrl.expectOne((r) => r.method === 'PATCH');
      expect(patch.request.url).toBe(`${LEADS_URL}/l1`);
      expect(patch.request.body).toEqual({ stageId: 's2' });
      patch.flush(successBody(lead('l1', 's2', -1)));
      await settle(harness);

      expect(toasts().some((t) => t.title === 'Lead updated')).toBe(true);
      reloadAll();
    });

    it('edits against the column the card is in now, even after it was dragged', async () => {
      const { harness, page } = await openPage();
      page.moveLead(entry(page, 'l1'), { stage: 'Contacted', index: 0 });
      ctrl.expectOne((r) => r.method === 'PATCH').flush(successBody(lead('l1', 's2', 0)));
      await settle(harness);
      ctrl.expectOne(STATS_URL).flush(statsBody());

      page.openEdit(entry(page, 'l1'));
      await settle(harness);
      ctrl.expectOne((r) => r.url === CARS_URL).flush(pagedBody([], 0, 1, 100));
      // The form says "Contacted" (s2): unchanged, so nothing about the column is sent.
      page.saveLead({
        ...draft,
        name: 'Aarav Shah',
        value: 100000,
        stageId: 's2',
        note: 'New note',
      });

      const patch = ctrl.expectOne((r) => r.method === 'PATCH' && r.url === `${LEADS_URL}/l1`);
      expect(patch.request.body).toEqual({ note: 'New note' });
      patch.flush(successBody(lead('l1', 's2', 0)));
      await settle(harness);
      reloadAll();
    });

    it('sends nothing, and just closes, when an edit changed nothing', async () => {
      const { harness, page } = await openPage();
      page.openEdit(entry(page, 'l1'));
      await settle(harness);
      ctrl.expectOne((r) => r.url === CARS_URL).flush(pagedBody([], 0, 1, 100));

      page.saveLead({ ...draft, name: 'Aarav Shah', value: 100000 });
      ctrl.expectNone((r) => r.method === 'PATCH');
      expect(page.editing()).toBeNull();
      expect(page.saving()).toBe(false);
    });

    it('deletes after confirmation and reloads', async () => {
      const { harness, page } = await openPage();
      page.deleting.set(entry(page, 'l3'));
      page.confirmDelete();

      const del = ctrl.expectOne((r) => r.method === 'DELETE');
      expect(del.request.url).toBe(`${LEADS_URL}/l3`);
      del.flush(successBody(null, 'Lead deleted successfully'));
      await settle(harness);

      expect(toasts().some((t) => t.title === 'Lead deleted')).toBe(true);
      reloadAll();
    });
  });

  describe('Refresh', () => {
    it('throws away what was not saved and fetches the board and the numbers afresh', async () => {
      const { harness, page, el } = await openPage();
      page.moveLead(entry(page, 'l2'), { stage: 'Contacted', index: 0 });
      await settle(harness);
      expect(columns(el)[1]).toContain('Meera Iyer');
      ctrl.expectOne((r) => r.method === 'PATCH'); // still in flight: never answered

      const refresh = Array.from(el.querySelectorAll('app-page-toolbar button')).find((b) =>
        b.textContent?.includes('Refresh'),
      ) as HTMLButtonElement;
      refresh.click();
      await settle(harness);
      reloadAll();
      await settle(harness);

      expect(columns(el)).toEqual([
        'New lead: Aarav Shah, Meera Iyer',
        'Contacted: Rohan Das',
        'Closed won: ',
      ]);
    });
  });
});
