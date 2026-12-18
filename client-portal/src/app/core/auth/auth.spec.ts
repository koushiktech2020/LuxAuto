import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom } from 'rxjs';
import { routes } from '@app/app.routes';
import { authInterceptor } from '@app/core/auth/auth.interceptor';
import { AuthService } from '@app/core/auth/auth.service';
import { settle } from '@app/testing/api-fixtures';
import { accessMap, errorBody, fullAccessAdmin, successBody } from '@app/testing/auth-fixtures';

const unauthorized = { status: 401, statusText: 'Unauthorized' };
const session = (accessToken: string, admin = fullAccessAdmin()) =>
  successBody({ accessToken, expiresIn: 900, admin });

function setup() {
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes),
      provideHttpClient(withInterceptors([authInterceptor])),
      provideHttpClientTesting(),
    ],
  });
  return {
    auth: TestBed.inject(AuthService),
    http: TestBed.inject(HttpClient),
    ctrl: TestBed.inject(HttpTestingController),
    router: TestBed.inject(Router),
  };
}

describe('AuthService', () => {
  it('starts signed out and keeps the token in memory only', async () => {
    const { auth, ctrl } = setup();
    expect(auth.isSignedIn()).toBe(false);
    expect(auth.token()).toBeNull();

    const login = firstValueFrom(auth.login('admin@luxauto.example', 'secret'));
    const request = ctrl.expectOne('/api/v1/auth/login');
    expect(request.request.body).toEqual({ email: 'admin@luxauto.example', password: 'secret' });
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush(session('token-1'));

    expect((await login).fullName).toBe('Admin Panel');
    expect(auth.token()).toBe('token-1');
    expect(auth.isSignedIn()).toBe(true);
    // The token is never written to browser storage (other settings, like the theme, may be).
    for (const storage of [localStorage, sessionStorage]) {
      const saved = Object.keys(storage).map((key) => storage.getItem(key) ?? '');
      expect(saved.some((value) => value.includes('token-1'))).toBe(false);
    }
  });

  it('signs straight back in on start-up when the refresh cookie is still valid', async () => {
    const { auth, ctrl } = setup();
    const restored = auth.restore();
    ctrl.expectOne('/api/v1/auth/refresh').flush(session('restored'));
    await restored;

    expect(auth.isSignedIn()).toBe(true);
    expect(auth.token()).toBe('restored');
  });

  it('stays signed out, without failing, when there is no valid cookie', async () => {
    const { auth, ctrl } = setup();
    const restored = auth.restore();
    ctrl.expectOne('/api/v1/auth/refresh').flush(errorBody('INVALID_REFRESH_TOKEN'), unauthorized);

    await expect(restored).resolves.toBeUndefined();
    expect(auth.isSignedIn()).toBe(false);
  });

  it('forgets the session on logout even if the server cannot be reached', async () => {
    const { auth, ctrl } = setup();
    auth.adopt(session('t').data);

    const done = firstValueFrom(auth.logout());
    ctrl.expectOne('/api/v1/auth/logout').error(new ProgressEvent('error'));
    await done;

    expect(auth.isSignedIn()).toBe(false);
    expect(auth.token()).toBeNull();
  });

  it('answers permission questions from the role: view reads, full also changes', () => {
    const { auth } = setup();
    auth.adopt({
      accessToken: 't',
      admin: fullAccessAdmin({ access: accessMap('none', { cars: 'view', orders: 'full' }) }),
    });

    expect(auth.can('cars')).toBe(true);
    expect(auth.can('cars', 'full')).toBe(false);
    expect(auth.can('orders', 'full')).toBe(true);
    expect(auth.can('users')).toBe(false);
  });
});

describe('authInterceptor', () => {
  it('adds the token to API calls only', () => {
    const { auth, http, ctrl } = setup();
    auth.adopt(session('abc').data);

    http.get('/api/v1/cars').subscribe();
    expect(ctrl.expectOne('/api/v1/cars').request.headers.get('Authorization')).toBe('Bearer abc');

    http.get('/assets/logo.svg').subscribe();
    expect(ctrl.expectOne('/assets/logo.svg').request.headers.has('Authorization')).toBe(false);
  });

  it('refreshes an expired token once and repeats the call without the user noticing', async () => {
    const { auth, http, ctrl } = setup();
    auth.adopt(session('old').data);

    const result = firstValueFrom(http.get('/api/v1/cars'));
    ctrl.expectOne('/api/v1/cars').flush(errorBody('INVALID_TOKEN'), unauthorized);
    ctrl.expectOne('/api/v1/auth/refresh').flush(session('new'));

    const retry = ctrl.expectOne('/api/v1/cars');
    expect(retry.request.headers.get('Authorization')).toBe('Bearer new');
    retry.flush({ data: ['car'] });

    await expect(result).resolves.toEqual({ data: ['car'] });
    expect(auth.token()).toBe('new');
  });

  it('sends one refresh when several calls expire together (refresh tokens work once)', async () => {
    const { auth, http, ctrl } = setup();
    auth.adopt(session('old').data);

    const first = firstValueFrom(http.get('/api/v1/cars'));
    const second = firstValueFrom(http.get('/api/v1/orders'));
    ctrl.expectOne('/api/v1/cars').flush({}, unauthorized);
    ctrl.expectOne('/api/v1/orders').flush({}, unauthorized);

    // expectOne fails if a second refresh was sent.
    ctrl.expectOne('/api/v1/auth/refresh').flush(session('new'));
    ctrl.expectOne('/api/v1/cars').flush({ data: 1 });
    ctrl.expectOne('/api/v1/orders').flush({ data: 2 });

    await expect(Promise.all([first, second])).resolves.toEqual([{ data: 1 }, { data: 2 }]);
  });

  it('ends the session and opens the login page when the refresh is refused', async () => {
    const { auth, http, ctrl, router } = setup();
    auth.adopt(session('old').data);
    await router.navigateByUrl('/login');

    const result = firstValueFrom(http.get('/api/v1/cars'));
    ctrl.expectOne('/api/v1/cars').flush({}, unauthorized);
    ctrl.expectOne('/api/v1/auth/refresh').flush(errorBody('REFRESH_TOKEN_REUSED'), unauthorized);

    await expect(result).rejects.toMatchObject({ status: 401 });
    expect(auth.isSignedIn()).toBe(false);
    await vi.waitFor(() => expect(router.url).toContain('/login'));
  });

  it('hands other errors straight to the caller without refreshing', async () => {
    const { auth, http, ctrl } = setup();
    auth.adopt(session('t').data);

    const result = firstValueFrom(http.post('/api/v1/cars', {}));
    ctrl
      .expectOne('/api/v1/cars')
      .flush(errorBody('VALIDATION_ERROR', 'Request validation failed', 422), {
        status: 422,
        statusText: 'Unprocessable',
      });

    await expect(result).rejects.toMatchObject({ status: 422 });
    ctrl.expectNone('/api/v1/auth/refresh');
    expect(auth.isSignedIn()).toBe(true);
  });

  it('does not try to refresh when a login attempt itself answers 401', async () => {
    const { auth, ctrl } = setup();
    const attempt = firstValueFrom(auth.login('a@b.co', 'wrong'));
    ctrl.expectOne('/api/v1/auth/login').flush(errorBody('INVALID_CREDENTIALS'), unauthorized);

    await expect(attempt).rejects.toMatchObject({ status: 401 });
    ctrl.expectNone('/api/v1/auth/refresh');
  });
});

describe('route guards', () => {
  it('send signed-out visitors to the login page and remember where they were going', async () => {
    const { router } = setup();
    await router.navigateByUrl('/orders-sales');
    expect(router.url).toBe('/login?returnUrl=%2Forders-sales');
  });

  it('keep signed-in users away from the login page', async () => {
    const { auth, router } = setup();
    auth.adopt(session('t').data);
    await router.navigateByUrl('/login');
    expect(router.url).toBe('/dashboard');
  });

  it('send a role to its first permitted page when it opens one it may not see', async () => {
    const { auth, router } = setup();
    auth.adopt({
      accessToken: 't',
      admin: fullAccessAdmin({ access: accessMap('none', { dashboard: 'view', orders: 'view' }) }),
    });

    await router.navigateByUrl('/car-management');
    expect(router.url).toBe('/dashboard');

    auth.adopt({
      accessToken: 't',
      admin: fullAccessAdmin({ access: accessMap('none', { orders: 'view' }) }),
    });
    await router.navigateByUrl('/crm');
    expect(router.url).toBe('/orders-sales'); // the dashboard is not theirs either
  });

  it('always leave Settings open: it is everyone’s own profile', async () => {
    const { auth, router } = setup();
    auth.adopt({ accessToken: 't', admin: fullAccessAdmin({ access: accessMap('none') }) });

    await router.navigateByUrl('/dashboard');
    expect(router.url).toBe('/settings');
  });

  it('guard Roles with the "Settings & Roles" area', async () => {
    const { auth, router } = setup();
    auth.adopt({
      accessToken: 't',
      admin: fullAccessAdmin({ access: accessMap('full', { settings: 'none' }) }),
    });
    await router.navigateByUrl('/roles');
    expect(router.url).toBe('/dashboard');
  });

  it('hide menu entries the role cannot open', async () => {
    const { auth } = setup();
    auth.adopt({
      accessToken: 't',
      admin: fullAccessAdmin({ access: accessMap('full', { cars: 'none', settings: 'none' }) }),
    });

    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/dashboard');
    harness.detectChanges();

    const links = Array.from(
      (harness.routeNativeElement as HTMLElement).querySelectorAll('app-sidebar a'),
    ).map((a) => a.textContent?.trim());
    expect(links).toContain('Orders & Sales');
    expect(links).toContain('Settings');
    expect(links).not.toContain('Car Management');
    expect(links).not.toContain('Roles');
  });
});

describe('login page', () => {
  async function openLogin(query = '') {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(`/login${query}`);
    harness.detectChanges();
    return { harness, el: harness.routeNativeElement as HTMLElement };
  }

  function fill(el: HTMLElement, email: string, password: string) {
    const set = (selector: string, value: string) => {
      const input = el.querySelector(selector) as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    set('input[type=email]', email);
    set('input[type=password]', password);
    el.querySelector('form')?.dispatchEvent(new Event('submit'));
  }

  it('does not call the server until the form is filled in correctly', async () => {
    const { ctrl } = setup();
    const { harness, el } = await openLogin();

    fill(el, 'not-an-email', '');
    harness.detectChanges();

    ctrl.expectNone('/api/v1/auth/login');
    expect(el.querySelectorAll('.field.invalid')).toHaveLength(2);
  });

  it('signs in and opens the page the user was heading for', async () => {
    const { ctrl, router, auth } = setup();
    const { harness, el } = await openLogin('?returnUrl=%2Fsettings');

    fill(el, ' admin@luxauto.example ', 'Admin#12345');
    ctrl.expectOne('/api/v1/auth/login').flush(session('fresh'));
    // The page it lands on starts loading its own data, which nobody answers here, so wait for
    // the navigation itself rather than for the app to go quiet.
    await settle(harness);

    expect(auth.isSignedIn()).toBe(true);
    expect(router.url).toBe('/settings');
  });

  it('never follows a return address that leaves the app', async () => {
    const { ctrl, router } = setup();
    const { harness, el } = await openLogin('?returnUrl=%2F%2Fevil.example');

    fill(el, 'admin@luxauto.example', 'Admin#12345');
    ctrl.expectOne('/api/v1/auth/login').flush(session('fresh'));
    await settle(harness); // the dashboard it lands on starts loading data nobody answers here

    expect(router.url).toBe('/dashboard');
  });

  it('shows the server’s reason when sign-in fails, and clears the password', async () => {
    const { ctrl, auth } = setup();
    const { harness, el } = await openLogin();

    fill(el, 'admin@luxauto.example', 'wrong-password');
    ctrl
      .expectOne('/api/v1/auth/login')
      .flush(errorBody('INVALID_CREDENTIALS', 'Incorrect email or password'), unauthorized);
    harness.detectChanges();

    expect(el.querySelector('[role=alert]')?.textContent).toContain('Incorrect email or password');
    expect((el.querySelector('input[type=password]') as HTMLInputElement).value).toBe('');
    expect(auth.isSignedIn()).toBe(false);
  });

  it('says so when the dev-server proxy cannot reach a stopped API (empty 500)', async () => {
    const { ctrl } = setup();
    const { harness, el } = await openLogin();

    fill(el, 'admin@luxauto.example', 'whatever');
    ctrl
      .expectOne('/api/v1/auth/login')
      .flush(null, { status: 500, statusText: 'Internal Server Error' });
    harness.detectChanges();

    expect(el.querySelector('[role=alert]')?.textContent).toContain('Cannot reach the server');
  });

  it('still shows a real server error message for a 500 that carries one', async () => {
    const { ctrl } = setup();
    const { harness, el } = await openLogin();

    fill(el, 'admin@luxauto.example', 'whatever');
    ctrl
      .expectOne('/api/v1/auth/login')
      .flush(errorBody('INTERNAL_ERROR', 'Something went wrong', 500), {
        status: 500,
        statusText: 'Internal Server Error',
      });
    harness.detectChanges();

    expect(el.querySelector('[role=alert]')?.textContent).toContain('Something went wrong');
  });

  it('says so when the server cannot be reached', async () => {
    const { ctrl } = setup();
    const { harness, el } = await openLogin();

    fill(el, 'admin@luxauto.example', 'whatever');
    ctrl.expectOne('/api/v1/auth/login').error(new ProgressEvent('error'));
    harness.detectChanges();

    expect(el.querySelector('[role=alert]')?.textContent).toContain('Cannot reach the server');
  });
});
