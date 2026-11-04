import { Component, input } from '@angular/core';

export interface ProgressItem {
  label: string;
  /** 0–100 */
  value: number;
  /** Text shown on the right; defaults to "<value>%". */
  caption?: string;
}

/** Labelled horizontal bars, e.g. sales by channel. */
@Component({
  selector: 'app-progress-list',
  template: `
    <ul>
      @for (item of items(); track item.label) {
        <li>
          <div class="row">
            <span>{{ item.label }}</span>
            <span class="caption">{{ item.caption ?? item.value + '%' }}</span>
          </div>
          <div
            class="track"
            role="progressbar"
            aria-valuemin="0"
            aria-valuemax="100"
            [attr.aria-valuenow]="item.value"
            [attr.aria-label]="item.label"
          >
            <div class="fill" [style.width.%]="item.value"></div>
          </div>
        </li>
      }
    </ul>
  `,
  styles: `
    ul {
      display: grid;
      gap: 14px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .row {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      font-size: 0.82rem;
    }
    .caption {
      color: var(--text-muted);
    }
    .track {
      height: 6px;
      margin-top: 6px;
      border-radius: 999px;
      background: var(--surface-hover);
      overflow: hidden;
    }
    .fill {
      height: 100%;
      border-radius: inherit;
      background: linear-gradient(90deg, var(--accent), var(--accent-strong));
    }
  `,
})
export class ProgressList {
  readonly items = input.required<readonly ProgressItem[]>();
}
