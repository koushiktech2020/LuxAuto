import { Component, computed, input } from '@angular/core';
import { Point, smoothArea, smoothLine } from '@app/shared/utils/svg-path';

const WIDTH = 120;
const HEIGHT = 44;
const PAD = 4;

let nextId = 0;

/** Tiny decorative trend line with a soft gradient fill. */
@Component({
  selector: 'app-sparkline',
  host: { style: 'display: block' },
  template: `
    <svg [attr.viewBox]="'0 0 ' + width + ' ' + height" aria-hidden="true">
      <defs>
        <linearGradient [attr.id]="gradientId" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="var(--accent)" stop-opacity="0.45" />
          <stop offset="1" stop-color="var(--accent)" stop-opacity="0.02" />
        </linearGradient>
      </defs>
      <path [attr.d]="area()" [attr.fill]="'url(#' + gradientId + ')'" />
      <path [attr.d]="line()" fill="none" stroke="var(--accent)" stroke-width="1.6" />
    </svg>
  `,
  styles: `
    svg {
      display: block;
      width: 100%;
      height: auto;
      overflow: visible;
    }
  `,
})
export class Sparkline {
  readonly values = input.required<readonly number[]>();

  protected readonly width = WIDTH;
  protected readonly height = HEIGHT;
  protected readonly gradientId = `spark-${nextId++}`;

  private readonly points = computed<Point[]>(() => {
    const values = this.values();
    const min = Math.min(...values);
    const span = Math.max(...values) - min || 1;
    return values.map((value, i) => ({
      x: PAD + ((WIDTH - PAD * 2) * i) / Math.max(values.length - 1, 1),
      y: HEIGHT - PAD - ((value - min) / span) * (HEIGHT - PAD * 2),
    }));
  });

  protected readonly line = computed(() => smoothLine(this.points()));
  protected readonly area = computed(() => smoothArea(this.points(), HEIGHT));
}
