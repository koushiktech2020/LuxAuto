import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { MonthlySales } from '@app/core/models/dashboard.models';
import { Router } from '@angular/router';
import { ToastService } from '@app/core/services/toast';
import { ChartMenu, MenuAction } from '@app/shared/ui/chart-menu/chart-menu';
import { Panel } from '@app/shared/ui/panel/panel';
import { niceScale } from '@app/shared/utils/chart-scale';
import { downloadCsv } from '@app/shared/utils/csv';

const WIDTH = 640;
const HEIGHT = 290;
const MARGIN = { top: 12, right: 6, bottom: 28, left: 36 };
const TIP = { width: 84, height: 44, gap: 14 };

type SalesAction = 'download' | 'best' | 'orders';

@Component({
  selector: 'app-sales-trend-chart',
  imports: [Panel, ChartMenu],
  templateUrl: './sales-trend-chart.html',
  styleUrl: './sales-trend-chart.scss',
})
export class SalesTrendChart {
  /** The year's months, or null while they load. */
  readonly data = input<MonthlySales | null>(null);

  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  protected readonly menuActions: readonly MenuAction<SalesAction>[] = [
    { id: 'download', label: 'Download CSV', icon: 'download' },
    { id: 'best', label: 'Highlight best month', icon: 'star' },
    { id: 'orders', label: 'View orders & sales', icon: 'orders' },
  ];

  protected readonly width = WIDTH;
  protected readonly height = HEIGHT;
  protected readonly margin = MARGIN;
  protected readonly tip = TIP;
  protected readonly year = computed(() => this.data()?.year ?? new Date().getFullYear());

  private readonly plotWidth = WIDTH - MARGIN.left - MARGIN.right;
  private readonly plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
  private readonly points = computed(() => this.data()?.points ?? []);
  private readonly axis = computed(() =>
    niceScale(Math.max(0, ...this.points().map((p) => p.sales)) * 1.2),
  );

  private y(value: number): number {
    return MARGIN.top + this.plotHeight * (1 - value / this.axis().max);
  }

  protected readonly ticks = computed(() =>
    this.axis().ticks.map((value) => ({ value, y: this.y(value) })),
  );

  protected readonly bars = computed(() =>
    this.points().map((point, i, all) => {
      const band = this.plotWidth / all.length;
      const cx = MARGIN.left + band * (i + 0.5);
      const barWidth = band * 0.7;
      const top = this.y(point.sales);
      return {
        ...point,
        cx,
        top,
        barX: cx - barWidth / 2,
        barWidth,
        barHeight: MARGIN.top + this.plotHeight - top,
        laneX: cx - band * 0.43,
        laneWidth: band * 0.86,
      };
    }),
  );

  protected readonly laneHeight = this.plotHeight;

  private readonly bestIndex = computed(() =>
    this.points().reduce((best, p, i, all) => (p.sales > (all[best]?.sales ?? 0) ? i : best), 0),
  );

  /** Starts on the best month; follows hover and keyboard focus afterwards. */
  protected readonly activeIndex = linkedSignal(() => this.bestIndex());
  /** Undefined until the months have loaded. */
  protected readonly active = computed(() => this.bars()[this.activeIndex()]);

  /** Tooltip card floats above the active bar, nudged sideways so it never leaves the plot. */
  protected readonly tooltipX = computed(() =>
    Math.min(
      Math.max((this.active()?.cx ?? 0) - TIP.width / 2, MARGIN.left),
      WIDTH - MARGIN.right - TIP.width,
    ),
  );
  protected readonly tooltipY = computed(() => (this.active()?.top ?? 0) - TIP.height - TIP.gap);

  protected onAction(action: SalesAction): void {
    switch (action) {
      case 'download':
        downloadCsv(`monthly-sales-${this.year()}.csv`, [
          ['Month', 'Year', 'Sales', 'Revenue'],
          ...this.points().map((p) => [p.month, this.year(), p.sales, p.revenue]),
        ]);
        this.toast.show(`Monthly sales ${this.year()} downloaded`);
        break;
      case 'best':
        this.activeIndex.set(this.bestIndex());
        break;
      case 'orders':
        void this.router.navigateByUrl('/orders-sales');
        break;
    }
  }
}
