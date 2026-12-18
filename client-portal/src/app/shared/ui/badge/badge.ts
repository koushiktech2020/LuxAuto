import { Component, input } from '@angular/core';

export type BadgeTone = 'success' | 'warning' | 'danger' | 'info' | 'accent' | 'neutral';

/** Small status pill: `<app-badge tone="success">Active</app-badge>`. */
@Component({
  selector: 'app-badge',
  host: { '[attr.data-tone]': 'tone()' },
  template: `<ng-content />`,
  styles: `
    :host {
      --tone: var(--text-muted);
      display: inline-flex;
      align-items: center;
      padding: 3px 10px;
      border-radius: 999px;
      background: color-mix(in srgb, var(--tone) 14%, transparent);
      color: var(--tone);
      font-size: 0.7rem;
      font-weight: 500;
      white-space: nowrap;
    }
    :host([data-tone='success']) {
      --tone: var(--success);
    }
    :host([data-tone='warning']) {
      --tone: var(--warning);
    }
    :host([data-tone='danger']) {
      --tone: var(--danger);
    }
    :host([data-tone='info']) {
      --tone: var(--info);
    }
    :host([data-tone='accent']) {
      --tone: var(--accent-text);
    }
  `,
})
export class Badge {
  readonly tone = input<BadgeTone>('neutral');
}
