import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { apiErrorMessage } from '@app/core/api/api-response';
import { AuthService } from '@app/core/auth/auth.service';
import { Icon } from '@app/shared/icons/icon';
import { ThemeToggle } from '@app/shared/ui/theme-toggle/theme-toggle';

/** The server's own message when it sent one, otherwise a plain explanation of what went wrong. */
function loginErrorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    const serverMessage = apiErrorMessage(error, '');
    // Status 0 is a network failure; a 5xx with no JSON body comes from the dev-server proxy or a
    // gateway when the API itself is not running. Either way the API did not answer.
    if (error.status === 0 || (error.status >= 500 && serverMessage === '')) {
      return 'Cannot reach the server. Make sure the API is running and try again.';
    }
    if (error.status === 429) {
      return 'Too many attempts. Please wait a few minutes and try again.';
    }
    if (serverMessage) {
      return serverMessage;
    }
  }
  return 'Something went wrong. Please try again.';
}

/** Only follow `returnUrl` to a page of this app, never to another site. */
function safeReturnUrl(url: string | null): string {
  return url && url.startsWith('/') && !url.startsWith('//') ? url : '/dashboard';
}

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, Icon, ThemeToggle],
  template: `
    <app-theme-toggle class="theme-corner" />
    <section class="surface">
      <span class="logo"><app-icon name="logo" [size]="34" [strokeWidth]="1.5" /></span>
      <h1>Sign in to LuxAuto</h1>
      <p class="lead">Use your team account to open the admin panel.</p>

      <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
        @if (error(); as message) {
          <p class="alert" role="alert">{{ message }}</p>
        }

        <label class="field" [class.invalid]="invalid('email')">
          <span>Email</span>
          <input
            type="email"
            formControlName="email"
            autocomplete="username"
            placeholder="you@company.com"
            [attr.aria-invalid]="invalid('email')"
          />
        </label>

        <label class="field" [class.invalid]="invalid('password')">
          <span>Password</span>
          <input
            type="password"
            formControlName="password"
            autocomplete="current-password"
            placeholder="Your password"
            [attr.aria-invalid]="invalid('password')"
          />
        </label>

        <button type="submit" class="btn btn-primary" [disabled]="submitting()">
          {{ submitting() ? 'Signing in…' : 'Sign in' }}
        </button>
      </form>
    </section>
  `,
  styles: `
    :host {
      position: relative;
      display: grid;
      place-items: center;
      min-height: 100dvh;
      padding: 16px;
    }
    .theme-corner {
      position: absolute;
      top: 16px;
      right: 16px;
    }
    section {
      display: grid;
      justify-items: center;
      gap: 8px;
      width: min(400px, 100%);
      padding: 36px 28px 28px;
      text-align: center;
    }
    .logo {
      display: grid;
      place-items: center;
      width: 64px;
      height: 64px;
      border-radius: 50%;
      background: var(--accent-soft);
      color: var(--accent);
    }
    h1 {
      margin: 8px 0 0;
      font-size: 1.4rem;
      font-weight: 500;
    }
    .lead {
      margin: 0 0 12px;
      font-size: 0.9rem;
      color: var(--text-muted);
    }
    form {
      display: grid;
      gap: 14px;
      width: 100%;
      text-align: left;
    }
    .alert {
      margin: 0;
      padding: 10px 12px;
      border: 1px solid var(--danger);
      border-radius: 10px;
      background: color-mix(in srgb, var(--danger) 10%, transparent);
      color: var(--danger);
      font-size: 0.82rem;
    }
    .btn {
      justify-content: center;
      margin-top: 4px;
    }
  `,
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly form = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);

  /** Shown red once the field has been visited (or a submit was attempted). */
  protected invalid(name: 'email' | 'password'): boolean {
    const control = this.form.controls[name];
    return control.touched && control.invalid;
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { email, password } = this.form.getRawValue();
    this.submitting.set(true);
    this.error.set(null);

    this.auth.login(email.trim(), password).subscribe({
      next: () => {
        const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
        void this.router.navigateByUrl(safeReturnUrl(returnUrl));
      },
      error: (error: unknown) => {
        this.submitting.set(false);
        this.error.set(loginErrorMessage(error));
        this.form.controls.password.reset();
      },
    });
  }
}
