import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '@app/shared/icons/icon';
import { ThemeToggle } from '@app/shared/ui/theme-toggle/theme-toggle';

/** Landing page after confirming logout. */
@Component({
  selector: 'app-signed-out',
  imports: [RouterLink, Icon, ThemeToggle],
  template: `
    <app-theme-toggle class="theme-corner" />
    <section class="surface">
      <span class="logo"><app-icon name="logo" [size]="34" [strokeWidth]="1.5" /></span>
      <h1>You've been signed out</h1>
      <p>
        Thanks for using LuxAuto. Sign in again whenever you're ready to pick up where you left off.
      </p>
      <a class="btn btn-primary" routerLink="/login">Sign in again</a>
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
      gap: 12px;
      width: min(420px, 100%);
      padding: 40px 28px;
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
    p {
      margin: 0 0 12px;
      font-size: 0.9rem;
      line-height: 1.55;
      color: var(--text-muted);
    }
  `,
})
export class SignedOut {}
