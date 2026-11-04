import { Component, input } from '@angular/core';

/** Subtitle on the left, action buttons (projected) on the right. */
@Component({
  selector: 'app-page-toolbar',
  template: `
    <p>{{ subtitle() }}</p>
    <div class="actions"><ng-content /></div>
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
    }
    p {
      margin: 0;
      font-size: 0.86rem;
      color: var(--text-muted);
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
  `,
})
export class PageToolbar {
  readonly subtitle = input.required<string>();
}
