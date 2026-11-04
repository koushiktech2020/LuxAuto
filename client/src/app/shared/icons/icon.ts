import { Component, computed, input } from '@angular/core';
import { ICONS, IconName } from '@app/shared/icons/icons';

@Component({
  selector: 'app-icon',
  host: { style: 'display: inline-flex; line-height: 0' },
  template: `
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      [attr.width]="size()"
      [attr.height]="size()"
      [attr.stroke-width]="strokeWidth()"
    >
      @for (d of paths(); track $index) {
        <path [attr.d]="d" />
      }
    </svg>
  `,
})
export class Icon {
  readonly name = input.required<IconName>();
  readonly size = input(20);
  readonly strokeWidth = input(1.7);

  protected readonly paths = computed(() => ICONS[this.name()]);
}
