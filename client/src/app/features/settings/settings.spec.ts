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
import { Settings } from '@app/features/settings/settings';
import { settle, verifyNoPending } from '@app/testing/api-fixtures';
import { accessMap, errorBody, fullAccessAdmin, successBody } from '@app/testing/auth-fixtures';

const SETTINGS_URL = '/api/v1/settings';

const settings = (over: Record<string, unknown> = {}) => ({
  profile: { fullName: 'Admin Panel', email: 'admin@luxauto.example', phone: '+1 555 010 4242' },
  business: { businessName: 'LuxAuto Motors', currency: 'USD', timezone: 'America/New_York' },
  notifications: {
    orders: true,
    payments: true,
    signups: false,
    inventory: true,
    weeklySummary: true,
  },
  security: { twoFactorEnabled: true },
  ...over,
});

interface PageApi {
  save(): void;
  reset(): void;
  refresh(): void;
  changingPassword: { (): boolean; set(value: boolean): void };
  changePassword(change: { currentPassword: string; newPassword: string }): void;
  refusedPassword: { (): string | null };
  passwordSaving: { (): boolean };
  saving: { (): boolean };
}

describe('Settings page', () => {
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
  const field = (el: HTMLElement, name: string) =>
    el.querySelector(`[formControlName=${name}]`) as HTMLInputElement;

  /** The switch next to a notification or security label, e.g. "New sign-ups". */
  const toggle = (el: HTMLElement, label: string) =>
    Array.from(el.querySelectorAll('.toggles li'))
      .find((li) => li.textContent?.includes(label))
      ?.querySelector('input') as HTMLInputElement;

  function type(input: HTMLInputElement, value: string) {
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  async function openPage(data = settings(), answer = true) {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/settings');
    await settle(harness);
    if (answer) {
      ctrl.expectOne(SETTINGS_URL).flush(successBody(data));
      await settle(harness);
    }
    const page = harness.fixture.debugElement.query(By.directive(Settings))
      .componentInstance as PageApi;
    return { harness, page, el: harness.routeNativeElement as HTMLElement };
  }

  describe('loading', () => {
    it('fills the form from the server, and shows the member’s role', async () => {
      const { el } = await openPage();

      expect(field(el, 'fullName').value).toBe('Admin Panel');
      expect(field(el, 'email').value).toBe('admin@luxauto.example');
      expect(field(el, 'phone').value).toBe('+1 555 010 4242');
      expect(field(el, 'businessName').value).toBe('LuxAuto Motors');
      expect(toggle(el, 'New sign-ups').checked).toBe(false);
      expect(toggle(el, 'New orders').checked).toBe(true);
      expect(toggle(el, 'Two-factor').checked).toBe(true);
      expect(el.querySelector('.profile-role')?.textContent).toContain('Super Admin');
    });

    it('keeps the form locked, and cannot be saved, until the settings arrive', async () => {
      const { el } = await openPage(settings(), false);

      expect(field(el, 'fullName').disabled).toBe(true);
      expect((el.querySelector('app-page-toolbar button[type=submit]') as HTMLButtonElement).disabled).toBe(true);
      ctrl.expectOne(SETTINGS_URL).flush(successBody(settings()));
    });

    it('reports a failed load instead of failing silently', async () => {
      const { harness } = await openPage(settings(), false);
      ctrl
        .expectOne(SETTINGS_URL)
        .flush(errorBody('INTERNAL_ERROR', 'Something went wrong', 500), {
          status: 500,
          statusText: 'Server Error',
        });
      await settle(harness);

      expect(toasts().some((t) => t.type === 'error' && t.title === 'Settings')).toBe(true);
    });

    it('lets a member without full Settings access change their own details, but not the business', async () => {
      TestBed.inject(AuthService).adopt({
        accessToken: 't',
        admin: fullAccessAdmin({ access: accessMap('view', { settings: 'view' }) }),
      });
      const { el } = await openPage();

      expect(field(el, 'fullName').disabled).toBe(false);
      expect(field(el, 'businessName').disabled).toBe(true);
      expect(el.textContent).toContain('Only team members with full Settings access');
    });
  });

  describe('saving', () => {
    it('sends only the fields that changed, and shows the new name everywhere', async () => {
      const { harness, page, el } = await openPage();
      type(field(el, 'fullName'), '  Koushik Das ');
      toggle(el, 'New sign-ups').click();
      page.save();
      expect(page.saving()).toBe(true);

      const patch = ctrl.expectOne((r) => r.method === 'PATCH');
      expect(patch.request.url).toBe(SETTINGS_URL);
      expect(patch.request.body).toEqual({
        profile: { fullName: 'Koushik Das' },
        notifications: { signups: true },
      });
      patch.flush(
        successBody(
          settings({
            profile: { fullName: 'Koushik Das', email: 'admin@luxauto.example', phone: '+1 555 010 4242' },
            notifications: { orders: true, payments: true, signups: true, inventory: true, weeklySummary: true },
          }),
        ),
      );
      await settle(harness);

      expect(page.saving()).toBe(false);
      expect(TestBed.inject(AuthService).admin()?.fullName).toBe('Koushik Das');
      expect(toasts().some((t) => t.title === 'Settings saved')).toBe(true);
      expect(field(el, 'fullName').value).toBe('Koushik Das');
    });

    it('treats an email that differs only in case as unchanged', async () => {
      const { page, el } = await openPage();
      type(field(el, 'email'), 'ADMIN@luxauto.example');
      page.save();

      ctrl.expectNone((r) => r.method === 'PATCH');
    });

    it('sends nothing when nothing changed', async () => {
      const { page } = await openPage();
      page.save();

      ctrl.expectNone((r) => r.method === 'PATCH');
    });

    it('refuses a blank name or a malformed email without asking the server', async () => {
      const { harness, page, el } = await openPage();
      type(field(el, 'fullName'), '   ');
      type(field(el, 'email'), 'not-an-email');
      page.save();
      await settle(harness);

      ctrl.expectNone((r) => r.method === 'PATCH');
      expect(el.textContent).toContain('Name is required.');
      expect(el.textContent).toContain('Enter a valid email address.');
    });

    it('marks the email field, without a toast, when the server says it is already registered', async () => {
      const { harness, page, el } = await openPage();
      type(field(el, 'email'), 'sara@mail.example');
      page.save();

      ctrl
        .expectOne((r) => r.method === 'PATCH')
        .flush(
          errorBody('CONFLICT', 'email already exists', 409, [
            { path: 'email', message: 'Must be unique' },
          ]),
          { status: 409, statusText: 'Conflict' },
        );
      await settle(harness);

      expect(el.textContent).toContain('This email is already registered.');
      expect(toasts().some((t) => t.type === 'error')).toBe(false);
      expect(page.saving()).toBe(false);
      expect(field(el, 'email').value).toBe('sara@mail.example');
    });

    it('explains any other refusal in a toast and keeps what was typed', async () => {
      const { harness, page, el } = await openPage();
      type(field(el, 'businessName'), 'Somebody Else');
      page.save();

      ctrl
        .expectOne((r) => r.method === 'PATCH')
        .flush(errorBody('FORBIDDEN', 'Only users with full Settings access can change business settings', 403), {
          status: 403,
          statusText: 'Forbidden',
        });
      await settle(harness);

      expect(toasts().find((t) => t.type === 'error')?.text).toContain('full Settings access');
      expect(field(el, 'businessName').value).toBe('Somebody Else');
    });
  });

  describe('discarding and refreshing', () => {
    it('Discard puts back what the server has, without asking it again', async () => {
      const { harness, page, el } = await openPage();
      type(field(el, 'fullName'), 'Someone Else');
      page.reset();
      await settle(harness);

      expect(field(el, 'fullName').value).toBe('Admin Panel');
      expect(toasts().some((t) => t.text === 'Changes discarded')).toBe(true);
    });

    it('Refresh reads the settings again and drops unsaved edits', async () => {
      const { harness, page, el } = await openPage();
      type(field(el, 'fullName'), 'Someone Else');
      page.refresh();
      await settle(harness);

      ctrl
        .expectOne(SETTINGS_URL)
        .flush(
          successBody(
            settings({
              profile: { fullName: 'Renamed Elsewhere', email: 'admin@luxauto.example', phone: '' },
            }),
          ),
        );
      await settle(harness);

      expect(field(el, 'fullName').value).toBe('Renamed Elsewhere');
    });
  });

  describe('changing the password', () => {
    const change = { currentPassword: 'Old-pass-1', newPassword: 'New-pass-22' };

    it('sends both passwords, closes the form and confirms', async () => {
      const { harness, page } = await openPage();
      page.changingPassword.set(true);
      page.changePassword(change);
      expect(page.passwordSaving()).toBe(true);

      const post = ctrl.expectOne('/api/v1/auth/change-password');
      expect(post.request.body).toEqual(change);
      post.flush(
        successBody({ accessToken: 'fresh', expiresIn: 900, admin: fullAccessAdmin() }),
      );
      await settle(harness);

      expect(page.passwordSaving()).toBe(false);
      expect(page.changingPassword()).toBe(false);
      expect(TestBed.inject(AuthService).token()).toBe('fresh');
      expect(toasts().some((t) => t.title === 'Password changed')).toBe(true);
    });

    it('marks the current password, without a toast, when the server refuses it', async () => {
      const { harness, page } = await openPage();
      page.changingPassword.set(true);
      page.changePassword(change);

      ctrl
        .expectOne('/api/v1/auth/change-password')
        .flush(errorBody('FORBIDDEN', 'The current password is incorrect', 403), {
          status: 403,
          statusText: 'Forbidden',
        });
      await settle(harness);

      expect(page.refusedPassword()).toBe('Old-pass-1');
      expect(page.changingPassword()).toBe(true); // the form stays open
      expect(toasts().some((t) => t.type === 'error')).toBe(false);
    });

    it('explains any other refusal in a toast', async () => {
      const { harness, page } = await openPage();
      page.changingPassword.set(true);
      page.changePassword(change);

      ctrl
        .expectOne('/api/v1/auth/change-password')
        .flush(errorBody('INTERNAL_ERROR', 'Something went wrong', 500), {
          status: 500,
          statusText: 'Server Error',
        });
      await settle(harness);

      expect(toasts().some((t) => t.title === 'Could not change the password')).toBe(true);
    });
  });
});
