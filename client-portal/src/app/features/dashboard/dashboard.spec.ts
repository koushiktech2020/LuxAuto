import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '@app/app.routes';
import { authInterceptor } from '@app/core/auth/auth.interceptor';
import { AuthService } from '@app/core/auth/auth.service';
import { ToastService } from '@app/core/services/toast';
import { settle, statsBody, verifyNoPending } from '@app/testing/api-fixtures';
import { errorBody, fullAccessAdmin, successBody } from '@app/testing/auth-fixtures';

const DASHBOARD_URL = '/api/v1/dashboard';
const GROWTH_URL = '/api/v1/dashboard/user-growth';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const growth = (period: string, count = 4) => ({
  period,
  points: Array.from({ length: count }, (_, i) => ({
    label: `P${i + 1}`,
    name: `Period ${i + 1}`,
    total: 100 + i * 10,
    signups: 5 + i,
    lastYear: 90 + i * 8,
  })),
});

const overview = (over: Record<string, unknown> = {}) => ({
  stats: statsBody().data,
  monthlySales: {
    year: 2026,
    points: MONTHS.map((month, i) => ({ month, sales: i === 9 ? 40 : i, revenue: i * 1000 })),
  },
  userGrowth: growth('yearly', 12),
  topBrands: [
    { name: 'Ferrari', orders: 12, share: 40, color: '#f7cd4f', textColor: '#1b1606' },
    { name: 'Bentley', orders: 9, share: 30, color: '#9b5cf6', textColor: '#ffffff' },
    { name: 'Lamborghini', orders: 9, share: 30, color: '#7ee65a', textColor: '#0f1d08' },
  ],
  ...over,
});

describe('Dashboard page', () => {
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
  const dashboardRequest = () => ctrl.expectOne((r) => r.url === DASHBOARD_URL);
  const growthButton = (el: HTMLElement, label: string) =>
    Array.from(el.querySelectorAll('app-user-growth-chart app-segmented button')).find(
      (b) => b.textContent?.trim() === label,
    ) as HTMLButtonElement;

  async function openPage(data = overview()) {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/dashboard');
    await settle(harness);
    dashboardRequest().flush(successBody(data));
    await settle(harness);
    return { harness, el: harness.routeNativeElement as HTMLElement };
  }

  it('asks for everything in one request, starting the growth chart on the year', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/dashboard');
    await settle(harness);

    const request = dashboardRequest();
    expect(request.request.params.get('period')).toBe('yearly');
    request.flush(successBody(overview()));
  });

  it('draws the cards and every chart from what the server sent', async () => {
    const { el } = await openPage();

    expect(el.querySelectorAll('app-stat-card')).toHaveLength(4);
    expect(el.querySelectorAll('app-sales-trend-chart g.column')).toHaveLength(12);
    expect(el.querySelector('app-sales-trend-chart')?.textContent).toContain('40 Sales'); // the best month
    expect(el.querySelectorAll('app-user-growth-chart g.column')).toHaveLength(12);
    expect(el.querySelectorAll('app-top-brands-chart g.bubble')).toHaveLength(3);
    expect(el.querySelector('app-top-brands-chart')?.textContent).toContain('Ferrari 40%');
  });

  it('draws empty charts, without breaking, for a dealership with no data yet', async () => {
    const { el } = await openPage(
      overview({
        monthlySales: { year: 2026, points: MONTHS.map((month) => ({ month, sales: 0, revenue: 0 })) },
        userGrowth: growth('yearly', 12),
        topBrands: [],
      }),
    );

    expect(el.querySelectorAll('app-top-brands-chart g.bubble')).toHaveLength(0);
    expect(el.querySelectorAll('app-sales-trend-chart g.column')).toHaveLength(12);
  });

  it('fetches only the growth chart when its period changes, keeping the old points meanwhile', async () => {
    const { harness, el } = await openPage();

    growthButton(el, 'Weekly').click();
    await settle(harness);
    const request = ctrl.expectOne((r) => r.url === GROWTH_URL);
    expect(request.request.params.get('period')).toBe('weekly');
    expect(el.querySelectorAll('app-user-growth-chart g.column')).toHaveLength(12); // still the year
    expect(el.querySelector('app-user-growth-chart app-panel.loading')).not.toBeNull();

    request.flush(successBody(growth('weekly', 7)));
    await settle(harness);
    expect(el.querySelectorAll('app-user-growth-chart g.column')).toHaveLength(7);
    expect(el.querySelector('app-user-growth-chart app-panel.loading')).toBeNull();

    // Back to the year needs no request: the first answer already has it.
    growthButton(el, 'Yearly').click();
    await settle(harness);
    expect(el.querySelectorAll('app-user-growth-chart g.column')).toHaveLength(12);
  });

  it('Refresh goes back to the year and fetches everything again', async () => {
    const { harness, el } = await openPage();
    growthButton(el, 'Weekly').click();
    await settle(harness);
    ctrl.expectOne((r) => r.url === GROWTH_URL).flush(successBody(growth('weekly', 7)));
    await settle(harness);

    (
      Array.from(el.querySelectorAll('app-page-toolbar button')).find((b) =>
        b.textContent?.includes('Refresh'),
      ) as HTMLButtonElement
    ).click();
    await settle(harness);

    dashboardRequest().flush(successBody(overview()));
    await settle(harness);
    expect(el.querySelectorAll('app-user-growth-chart g.column')).toHaveLength(12);
  });

  it('reports a failed load instead of failing silently', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/dashboard');
    await settle(harness);

    dashboardRequest().flush(errorBody('INTERNAL_ERROR', 'Something went wrong', 500), {
      status: 500,
      statusText: 'Server Error',
    });
    await settle(harness);

    expect(toasts().some((t) => t.type === 'error' && t.title === 'Dashboard')).toBe(true);
  });
});
