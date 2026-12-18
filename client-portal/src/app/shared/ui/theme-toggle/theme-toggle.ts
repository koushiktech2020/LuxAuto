import { Component, inject } from '@angular/core';
import { ThemeService } from '@app/core/services/theme';
import { Icon } from '@app/shared/icons/icon';

/** Dark / light switch. Used in the header and on the pages shown before signing in. */
@Component({
  selector: 'app-theme-toggle',
  imports: [Icon],
  template: `
    <div class="theme" role="radiogroup" aria-label="Theme">
      <button
        type="button"
        role="radio"
        aria-label="Dark theme"
        [class.active]="themeService.theme() === 'dark'"
        [attr.aria-checked]="themeService.theme() === 'dark'"
        (click)="themeService.set('dark')"
      >
        <app-icon name="moon" [size]="16" />
      </button>
      <button
        type="button"
        role="radio"
        aria-label="Light theme"
        [class.active]="themeService.theme() === 'light'"
        [attr.aria-checked]="themeService.theme() === 'light'"
        (click)="themeService.set('light')"
      >
        <app-icon name="sun" [size]="16" />
      </button>
    </div>
  `,
  styles: `
    .theme {
      display: flex;
      gap: 4px;
      padding: 3px;
      border: 1px solid var(--border);
      border-radius: 999px;
      background: var(--surface-2);
    }

    button {
      display: grid;
      place-items: center;
      width: 32px;
      height: 32px;
      border: 1px solid transparent;
      border-radius: 50%;
      background: transparent;
      color: var(--text-muted);
      transition:
        color 0.2s,
        border-color 0.2s,
        background 0.2s;

      &.active {
        color: var(--text);
        border-color: var(--border-strong);
        background: var(--surface-1);
      }
    }
  `,
})
export class ThemeToggle {
  protected readonly themeService = inject(ThemeService);
}
