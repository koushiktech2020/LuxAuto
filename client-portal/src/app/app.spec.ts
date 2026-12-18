import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '@app/app.routes';
import { AuthService } from '@app/core/auth/auth.service';
import { Session } from '@app/core/services/session';
import { settle } from '@app/testing/api-fixtures';
import { fullAccessAdmin, successBody } from '@app/testing/auth-fixtures';

async function open(url: string): Promise<{ harness: RouterTestingHarness; el: HTMLElement }> {
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url);
  harness.detectChanges();
  return { harness, el: harness.routeNativeElement as HTMLElement };
}

/** Pages whose content comes from the API; they have their own specs. */
const API_PAGES = new Set([
  'car-management',
  'orders-sales',
  'user-management',
  'transactions',
  'content',
  'crm',
  'reports',
  'support',
  'roles',
]);

describe('Admin shell', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    });
    // The shell sits behind the sign-in, so every test starts as a signed-in Super Admin.
    TestBed.inject(AuthService).adopt({ accessToken: 'test-token', admin: fullAccessAdmin() });
  });

  it('renders the sidebar menu and the page title', async () => {
    const { el } = await open('/dashboard');

    const links = Array.from(el.querySelectorAll('app-sidebar a')).map((a) =>
      a.textContent?.trim(),
    );
    expect(links).toContain('Dashboard');
    expect(links).toContain('Car Management');
    expect(el.querySelector('app-header h1')?.textContent).toContain('Dashboard');
  });

  it('shows real content on every menu page', async () => {
    const paths = [
      'car-management',
      'orders-sales',
      'user-management',
      'transactions',
      'content',
      'crm',
      'settings',
      'reports',
      'support',
      'roles',
    ];

    // One harness per test: it is reused to visit each page in turn.
    const harness = await RouterTestingHarness.create();
    for (const path of paths) {
      await harness.navigateByUrl(`/${path}`);
      harness.detectChanges();
      const el = harness.routeNativeElement as HTMLElement;
      expect(el.querySelector('main .page'), path).not.toBeNull();
      // Settings is a form, so it has no statistic cards; connected pages get theirs from the API
      // (see their own specs), which this test does not answer.
      if (path !== 'settings' && !API_PAGES.has(path)) {
        expect(el.querySelectorAll('main app-stat-card').length, path).toBeGreaterThan(0);
      }
    }
  });

  it('opens the notifications menu and marks everything as read', async () => {
    const { harness, el } = await open('/dashboard');
    const ctrl = TestBed.inject(HttpTestingController);
    const note = (id: string, read: boolean) => ({
      id,
      icon: 'orders',
      title: `Note ${id}`,
      text: 'Something happened.',
      createdAt: new Date(Date.now() - 5 * 60_000).toISOString(),
      read,
    });
    ctrl
      .expectOne((r) => r.url === '/api/v1/notifications')
      .flush(successBody([note('1', false), note('2', false), note('3', false), note('4', true)], 'OK', { unread: 3 }));
    await settle(harness);
    expect(el.querySelector('.notifications')).toBeNull();
    expect(el.querySelector('.bell .count')?.textContent?.trim()).toBe('3');

    (el.querySelector('.bell') as HTMLButtonElement).click();
    harness.detectChanges();
    expect(el.querySelector('.notifications')).not.toBeNull();
    expect(el.querySelectorAll('.notifications li')).toHaveLength(4);
    expect(el.querySelector('.notifications .n-time')?.textContent).toContain('5 min ago');

    (el.querySelector('.menu-head .link-btn') as HTMLButtonElement).click();
    harness.detectChanges();
    expect(el.querySelector('.bell .count')).toBeNull();
    ctrl.expectOne('/api/v1/notifications/read-all').flush(successBody(null));
  });

  it('opens the admin menu', async () => {
    const { harness, el } = await open('/dashboard');

    (el.querySelector('.profile') as HTMLButtonElement).click();
    harness.detectChanges();

    expect(el.querySelector('.account')?.textContent).toContain('Logout');
  });

  it('asks for confirmation before logging out', async () => {
    const { harness, el } = await open('/dashboard');
    const session = TestBed.inject(Session);
    const dialog = el.querySelector('dialog') as HTMLDialogElement;
    expect(dialog.open).toBe(false);

    (el.querySelector('app-sidebar .logout') as HTMLButtonElement).click();
    harness.detectChanges();
    expect(session.logoutPending()).toBe(true);
    expect(dialog.open).toBe(true);

    // Cancel keeps the user signed in.
    (dialog.querySelector('.btn:not(.btn-danger)') as HTMLButtonElement).click();
    harness.detectChanges();
    expect(session.logoutPending()).toBe(false);
    expect(TestBed.inject(Router).url).toBe('/dashboard');

    // Confirm leaves the admin area.
    session.requestLogout();
    harness.detectChanges();
    (dialog.querySelector('.btn-danger') as HTMLButtonElement).click();
    // Logging out ends the session on the server first, then leaves the admin area.
    TestBed.inject(HttpTestingController)
      .expectOne('/api/v1/auth/logout')
      .flush(null, { status: 204, statusText: 'No Content' });
    await settle(harness);
    expect(TestBed.inject(Router).url).toBe('/signed-out');
    expect(TestBed.inject(AuthService).isSignedIn()).toBe(false);
  });
});
