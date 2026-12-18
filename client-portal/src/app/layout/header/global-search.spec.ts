import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { GlobalSearchApi, searchPages } from '@app/layout/header/global-search';
import { successBody } from '@app/testing/auth-fixtures';

describe('searchPages', () => {
  const everything = () => true;

  it('returns nothing for a blank term', () => {
    expect(searchPages('   ', everything)).toEqual([]);
  });

  it('finds pages by name, ignoring case, and needs every word to match', () => {
    expect(searchPages('DASH', everything)[0]).toMatchObject({
      kind: 'Page',
      title: 'Dashboard',
      path: '/dashboard',
    });
    expect(searchPages('car zzzz', everything)).toEqual([]);
  });

  it('leaves out pages the caller may not open', () => {
    const titles = searchPages('s', (item) => item.module !== 'support').map((r) => r.title);
    expect(titles).toContain('Settings');
    expect(titles).not.toContain('Support');
  });
});

describe('GlobalSearchApi', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });

  it('asks the server and gives each record its icon and page', () => {
    const ctrl = TestBed.inject(HttpTestingController);
    let found: unknown;
    TestBed.inject(GlobalSearchApi)
      .records('khan')
      .subscribe((results) => (found = results));

    const request = ctrl.expectOne((r) => r.url === '/api/v1/search');
    expect(request.request.params.get('q')).toBe('khan');
    request.flush(
      successBody([
        { kind: 'User', id: 'u1', title: 'Sara Khan', subtitle: 'sara@mail.example · Buyer', query: 'Sara Khan' },
        { kind: 'Order', id: 'o1', title: '#ORD-2041 · Sara Khan', subtitle: 'Ghost · Paid', query: '#ORD-2041' },
      ]),
    );

    expect(found).toEqual([
      {
        kind: 'User',
        title: 'Sara Khan',
        subtitle: 'sara@mail.example · Buyer',
        query: 'Sara Khan',
        icon: 'users',
        path: '/user-management',
      },
      {
        kind: 'Order',
        title: '#ORD-2041 · Sara Khan',
        subtitle: 'Ghost · Paid',
        query: '#ORD-2041',
        icon: 'orders',
        path: '/orders-sales',
      },
    ]);
    ctrl.verify();
  });
});
