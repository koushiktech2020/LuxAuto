import { Component, input, model } from '@angular/core';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

/** Pill-style single choice control. Use with two-way binding: `[(value)]="period"`. */
@Component({
  selector: 'app-segmented',
  template: `
    <div class="group" role="radiogroup" [attr.aria-label]="label()">
      @for (option of options(); track option.value) {
        <button
          type="button"
          role="radio"
          [class.active]="option.value === value()"
          [attr.aria-checked]="option.value === value()"
          (click)="value.set(option.value)"
        >
          {{ option.label }}
        </button>
      }
    </div>
  `,
  styles: `
    .group {
      display: inline-flex;
      gap: 6px;
    }
    button {
      font: inherit;
      font-size: 0.75rem;
      padding: 5px 12px;
      border-radius: 999px;
      border: 1px solid var(--border-strong);
      background: transparent;
      color: var(--text);
      cursor: pointer;
      transition:
        background 0.2s,
        color 0.2s,
        border-color 0.2s;
    }
    button:hover {
      border-color: var(--accent);
    }
    button.active {
      background: var(--accent);
      border-color: var(--accent);
      color: var(--accent-ink);
      font-weight: 600;
    }
  `,
})
export class Segmented<T extends string> {
  readonly options = input.required<readonly SegmentedOption<T>[]>();
  readonly label = input('');
  readonly value = model.required<T>();
}
