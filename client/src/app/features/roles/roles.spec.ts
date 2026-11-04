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
import { Roles } from '@app/features/roles/roles';
import { settle, statsBody, verifyNoPending } from '@app/testing/api-fixtures';
import { accessMap, errorBody, fullAccessAdmin, successBody } from '@app/testing/auth-fixtures';

const ROLES_URL = '/api/v1/roles';
const STATS_URL = '/api/v1/roles/stats';

const MODULES = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'cars', label: 'Car Management' },
  { key: 'settings', label: 'Settings & Roles' },
];

const everyModule = (level: string) => Object.fromEntries(MODULES.map((m) => [m.key, level]));

const role = (over: Record<string, unknown> = {}) => ({
  id: 'r2',
  name: 'Manager',
  description: 'Oversees inventory, orders and reporting.',
  tone: 'info',
  locked: false,
  access: { dashboard: 'full', cars: 'view', settings: 'none' },
  members: 5,
  createdAt: '2026-01-14T10:00:00.000Z',
  updatedAt: '2026-10-27T10:00:00.000Z',
  ...over,
});

const superAdmin = role({
  id: 'r1',
  name: 'Super Admin',
  tone: 'accent',
  locked: true,
  access: everyModule('full'),
  members: 2,
});

interface PageApi {
  cycleAccess(role: object, module: string): void;
  saveRole(draft: object): void;
  confirmDelete(): void;
  deleting: { set(value: unknown): void };
  editing: { (): unknown; set(value: unknown): void };
  creating: { (): boolean; set(value: boolean): void };
  saving: { (): boolean };
  takenNames: { (): string[] };
}

describe('Roles page', () => {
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
  /** The permission matrix is the table inside `.matrix`; the roles list above it is a data table. */
  const matrixRows = (el: HTMLElement) => el.querySelectorAll('.matrix tbody tr');
  const matrixCell = (el: HTMLElement, moduleRow: number, roleColumn: number) =>
    matrixRows(el)[moduleRow]?.querySelectorAll('td')[roleColumn]?.textContent;
  const listRows = (el: HTMLElement) =>
    Array.from(el.querySelectorAll('app-data-table tbody tr'));

  /** Answers the two requests a (re)load makes. */
  function answerReload(roles: object[] = [superAdmin, role()]) {
    ctrl
      .expectOne((r) => r.url === ROLES_URL)
      .flush(successBody(roles, 'OK', { modules: MODULES }));
    ctrl.expectOne(STATS_URL).flush(statsBody());
  }

  async function openPage(roles: object[] = [superAdmin, role()]) {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/roles');
    await settle(harness);
    const page = harness.fixture.debugElement.query(By.directive(Roles))
      .componentInstance as PageApi;
    answerReload(roles);
    await settle(harness);
    return { harness, page, el: harness.routeNativeElement as HTMLElement };
  }

  describe('loading', () => {
    it('shows each role with its member count, and the matrix with the server’s module names', async () => {
      const { el } = await openPage();

      const rows = listRows(el);
      expect(rows).toHaveLength(2);
      expect(rows[1]?.textContent).toContain('Manager');
      expect(rows[1]?.textContent).toContain('Oversees inventory');
      expect(rows[1]?.textContent).toContain('5');
      expect(rows[1]?.textContent).toContain('14 Jan 2026');
      expect(el.querySelectorAll('app-stat-card')).toHaveLength(4);

      const rowNames = Array.from(el.querySelectorAll('.matrix tbody th')).map((th) => th.textContent?.trim());
      expect(rowNames).toEqual(['Dashboard', 'Car Management', 'Settings & Roles']);
      expect(matrixCell(el, 0, 0)).toContain('Full'); // Super Admin
      expect(matrixCell(el, 1, 1)).toContain('View'); // Manager
      expect(matrixCell(el, 2, 1)).toContain('None');
    });

    it('locks the built-in role', async () => {
      const { el } = await openPage();
      const cells = el.querySelectorAll('.matrix tbody tr:first-child button.cell');

      expect((cells[0] as HTMLButtonElement).disabled).toBe(true); // Super Admin
      expect((cells[1] as HTMLButtonElement).disabled).toBe(false); // Manager
      const buttons = (row: Element | undefined) =>
        Array.from(row?.querySelectorAll('.row-actions button') ?? []) as HTMLButtonElement[];
      expect(buttons(listRows(el)[0]).map((b) => b.disabled)).toEqual([true, true]); // Super Admin
      expect(buttons(listRows(el)[1]).map((b) => b.disabled)).toEqual([false, false]); // Manager
    });

    it('is read-only for someone who may only view Settings', async () => {
      TestBed.inject(AuthService).adopt({
        accessToken: 't',
        admin: fullAccessAdmin({ access: accessMap('view') }),
      });
      const { el } = await openPage();

      expect(
        Array.from(el.querySelectorAll('.matrix tbody button.cell')).every((b) => (b as HTMLButtonElement).disabled),
      ).toBe(true);
      expect(el.querySelectorAll('app-data-table .row-actions')).toHaveLength(0); // no edit or delete
      expect((el.querySelector('app-page-toolbar .btn-primary') as HTMLButtonElement).disabled).toBe(true);
    });

    it('reports a failed load instead of failing silently', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/roles');
      await settle(harness);

      ctrl
        .expectOne((r) => r.url === ROLES_URL)
        .flush(errorBody('INTERNAL_ERROR', 'Something went wrong', 500), {
          status: 500,
          statusText: 'Server Error',
        });
      ctrl.expectOne(STATS_URL).flush(statsBody());
      await settle(harness);

      expect(toasts().some((t) => t.type === 'error' && t.title === 'Roles')).toBe(true);
    });
  });

  describe('the matrix', () => {
    it('steps a cell None, View, Full on screen at once and saves only that cell', async () => {
      const { harness, page, el } = await openPage();
      (matrixRows(el)[2]?.querySelectorAll('button.cell')[1] as HTMLButtonElement).click();
      await settle(harness);

      expect(matrixCell(el, 2, 1)).toContain('View'); // before the server has answered
      const patch = ctrl.expectOne((r) => r.method === 'PATCH');
      expect(patch.request.url).toBe(`${ROLES_URL}/r2`);
      expect(patch.request.body).toEqual({ access: { settings: 'view' } });
      patch.flush(successBody(role()));
      expect(page).toBeTruthy();
    });

    it('puts the matrix back, and says why, when the server refuses the change', async () => {
      const { harness, el } = await openPage();
      (matrixRows(el)[2]?.querySelectorAll('button.cell')[1] as HTMLButtonElement).click();
      await settle(harness);

      ctrl
        .expectOne((r) => r.method === 'PATCH')
        .flush(errorBody('FORBIDDEN', 'Manager is built in and cannot be changed', 403), {
          status: 403,
          statusText: 'Forbidden',
        });
      await settle(harness);
      answerReload();
      await settle(harness);

      expect(toasts().find((t) => t.type === 'error')?.text).toContain('cannot be changed');
      expect(matrixCell(el, 2, 1)).toContain('None');
    });
  });

  describe('creating, editing and deleting', () => {
    const draft = {
      name: 'Finance Officer',
      description: 'Reviews payments.',
      tone: 'success',
      access: { dashboard: 'view', cars: 'none', settings: 'none' },
    };

    it('creates a role: sends the draft, confirms, closes the form and reloads', async () => {
      const { harness, page } = await openPage();
      page.creating.set(true);
      page.saveRole(draft);
      expect(page.saving()).toBe(true);

      const post = ctrl.expectOne((r) => r.method === 'POST');
      expect(post.request.body).toEqual(draft);
      post.flush(successBody(role({ id: 'r3', ...draft }), 'Created'), {
        status: 201,
        statusText: 'Created',
      });
      await settle(harness);

      expect(page.saving()).toBe(false);
      expect(page.creating()).toBe(false);
      expect(toasts().some((t) => t.title === 'Role created')).toBe(true);
      answerReload();
    });

    it('marks the name field, without a toast, when the server says it is already used', async () => {
      const { harness, page } = await openPage();
      page.creating.set(true);
      page.saveRole(draft);

      ctrl
        .expectOne((r) => r.method === 'POST')
        .flush(
          errorBody('CONFLICT', 'name already exists', 409, [
            { path: 'name', message: 'Must be unique' },
          ]),
          { status: 409, statusText: 'Conflict' },
        );
      await settle(harness);

      expect(page.takenNames()).toContain('Finance Officer');
      expect(page.creating()).toBe(true); // the form stays open
      expect(toasts().some((t) => t.type === 'error')).toBe(false);
    });

    it('does not let a role take another role’s name, but lets it keep its own', async () => {
      const { page } = await openPage();
      expect(page.takenNames()).toEqual(['Super Admin', 'Manager']);

      page.editing.set(role());
      expect(page.takenNames()).toEqual(['Super Admin']);
    });

    it('sends only the fields and the modules that changed when editing', async () => {
      const { harness, page } = await openPage();
      page.editing.set(role());
      page.saveRole({
        name: 'Manager',
        description: 'Oversees everything.',
        tone: 'info',
        access: { dashboard: 'full', cars: 'full', settings: 'none' },
      });

      const patch = ctrl.expectOne((r) => r.method === 'PATCH');
      expect(patch.request.body).toEqual({
        description: 'Oversees everything.',
        access: { cars: 'full' },
      });
      patch.flush(successBody(role()));
      await settle(harness);

      expect(toasts().some((t) => t.title === 'Role updated')).toBe(true);
      answerReload();
    });

    it('sends nothing, and just closes, when an edit changed nothing', async () => {
      const { page } = await openPage();
      page.editing.set(role());
      page.saveRole({
        name: 'Manager',
        description: 'Oversees inventory, orders and reporting.',
        tone: 'info',
        access: { dashboard: 'full', cars: 'view', settings: 'none' },
      });

      ctrl.expectNone((r) => r.method === 'PATCH');
      expect(page.editing()).toBeNull();
    });

    it('deletes after confirmation and reloads', async () => {
      const { harness, page } = await openPage();
      page.deleting.set(role());
      page.confirmDelete();

      const del = ctrl.expectOne((r) => r.method === 'DELETE');
      expect(del.request.url).toBe(`${ROLES_URL}/r2`);
      del.flush(successBody(null, 'Role deleted successfully'));
      await settle(harness);

      expect(toasts().some((t) => t.title === 'Role deleted')).toBe(true);
      answerReload([superAdmin]);
    });

    it('shows the server’s reason when a role cannot be deleted', async () => {
      const { harness, page } = await openPage();
      page.deleting.set(role());
      page.confirmDelete();

      ctrl
        .expectOne((r) => r.method === 'DELETE')
        .flush(
          errorBody('CONFLICT', '5 team members hold this role. Move them to another role first.', 409),
          { status: 409, statusText: 'Conflict' },
        );
      await settle(harness);

      expect(toasts().some((t) => t.text.includes('hold this role'))).toBe(true);
    });
  });
});
