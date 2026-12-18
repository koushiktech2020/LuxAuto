import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '@app/app.routes';
import { ThemeService } from '@app/core/services/theme';

const root = () => document.documentElement;

describe('theme', () => {
  afterEach(() => {
    localStorage.clear();
    root().dataset['theme'] = 'dark';
  });

  it('applies the saved choice as soon as the service exists, before any screen is drawn', () => {
    localStorage.setItem('luxauto-theme', 'light');
    TestBed.inject(ThemeService);
    expect(root().dataset['theme']).toBe('light');
  });

  it('falls back to dark when nothing, or something odd, was saved', () => {
    localStorage.setItem('luxauto-theme', 'purple');
    TestBed.inject(ThemeService);
    expect(root().dataset['theme']).toBe('dark');
  });

  it('can be switched on the login page, before anyone has signed in, and is remembered', async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/login');
    harness.detectChanges();
    const el = harness.routeNativeElement as HTMLElement;

    const light = el.querySelector('[aria-label="Light theme"]') as HTMLButtonElement;
    light.click();
    harness.detectChanges();
    await harness.fixture.whenStable();

    expect(root().dataset['theme']).toBe('light');
    expect(localStorage.getItem('luxauto-theme')).toBe('light');
    expect(light.getAttribute('aria-checked')).toBe('true');

    (el.querySelector('[aria-label="Dark theme"]') as HTMLButtonElement).click();
    harness.detectChanges();
    await harness.fixture.whenStable();
    expect(root().dataset['theme']).toBe('dark');
  });
});
