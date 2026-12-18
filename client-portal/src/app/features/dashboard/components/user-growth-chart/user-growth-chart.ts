import { Component, computed, input, linkedSignal, model } from '@angular/core';
import { GrowthPeriod, UserGrowthPoint } from '@app/core/models/dashboard.models';
import { Panel } from '@app/shared/ui/panel/panel';
import { Segmented, SegmentedOption } from '@app/shared/ui/segmented/segmented';
import { compactNumber, niceScale } from '@app/shared/utils/chart-scale';
import { Point, smoothArea, smoothLine } from '@app/shared/utils/svg-path';

const WIDTH = 780;
const HEIGHT = 340;
const MARGIN = { top: 10, right: 12, bottom: 28, left: 42 };
const PLOT_WIDTH = WIDTH - MARGIN.left - MARGIN.right;
const PLOT_HEIGHT = HEIGHT - MARGIN.top - MARGIN.bottom;
const BASELINE = MARGIN.top + PLOT_HEIGHT;

const TOOLTIP = { width: 88, height: 44, offset: 12 };

@Component({
  selector: 'app-user-growth-chart',
  imports: [Panel, Segmented],
  templateUrl: './user-growth-chart.html',
  styleUrl: './user-growth-chart.scss',
})
export class UserGrowthChart {
  /** The points for the chosen period; empty until they have loaded. */
  readonly points = input<readonly UserGrowthPoint[]>([]);
  /** True while the points for a newly chosen period are on their way. */
  readonly loading = input(false);
  /** The chosen period; the parent fetches the points for it. */
  readonly period = model<GrowthPeriod>('yearly');

  protected readonly width = WIDTH;
  protected readonly height = HEIGHT;
  protected readonly margin = MARGIN;
  protected readonly baseline = BASELINE;
  protected readonly tooltipSize = TOOLTIP;

  protected readonly periods: readonly SegmentedOption<GrowthPeriod>[] = [
    { value: 'weekly', label: 'Weekly' },
    { value: 'monthly', label: 'Month' },
    { value: 'yearly', label: 'Yearly' },
  ];
  private readonly axis = computed(() =>
    niceScale(Math.max(0, ...this.points().flatMap((p) => [p.total, p.signups, p.lastYear])), 8),
  );

  private readonly y = computed(() => {
    const max = this.axis().max;
    return (value: number) => BASELINE - (value / max) * PLOT_HEIGHT;
  });

  protected readonly ticks = computed(() =>
    this.axis().ticks.map((value) => ({
      y: this.y()(value),
      label: value === 0 ? '0' : compactNumber(value),
      key: value,
    })),
  );

  protected readonly columns = computed(() => {
    const points = this.points();
    const band = PLOT_WIDTH / points.length;
    const y = this.y();
    return points.map((point, i) => {
      const cx = MARGIN.left + band * (i + 0.5);
      return {
        ...point,
        cx,
        bandX: MARGIN.left + band * i,
        band,
        barWidth: band * 0.6,
        barY: y(point.signups),
        totalY: y(point.total),
        totalLabel: compactNumber(point.total),
      };
    });
  });

  private readonly totalPoints = computed<Point[]>(() =>
    this.columns().map((c) => ({ x: c.cx, y: c.totalY })),
  );

  protected readonly totalLine = computed(() => smoothLine(this.totalPoints()));
  protected readonly totalArea = computed(() => smoothArea(this.totalPoints(), BASELINE));
  protected readonly lastYearLine = computed(() =>
    smoothLine(this.columns().map((c) => ({ x: c.cx, y: this.y()(c.lastYear) }))),
  );

  /** Resets to a sensible default whenever the period (and so the data) changes. */
  protected readonly activeIndex = linkedSignal(() => Math.max(0, Math.min(6, this.points().length - 1)));
  /** Undefined until the points have loaded. */
  protected readonly active = computed(() => this.columns()[this.activeIndex()]);

  /** Part of the line before the active point is drawn in gold. */
  protected readonly goldWidth = computed(() => (this.active()?.cx ?? MARGIN.left) - MARGIN.left);

  protected readonly tooltip = computed(() => {
    const { cx, totalY } = this.active() ?? { cx: MARGIN.left, totalY: BASELINE };
    const fitsRight = cx + TOOLTIP.offset + TOOLTIP.width < WIDTH - MARGIN.right;
    const x = fitsRight ? cx + TOOLTIP.offset : cx - TOOLTIP.offset - TOOLTIP.width;
    const y = Math.min(
      Math.max(totalY - TOOLTIP.height / 2, MARGIN.top),
      BASELINE - TOOLTIP.height,
    );
    return { x, y };
  });
}
