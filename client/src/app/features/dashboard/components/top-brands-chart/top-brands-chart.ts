import { Component, computed, inject, input, signal } from '@angular/core';
import { BrandShare } from '@app/core/models/dashboard.models';
import { Router } from '@angular/router';
import { ToastService } from '@app/core/services/toast';
import { ChartMenu, MenuAction } from '@app/shared/ui/chart-menu/chart-menu';
import { Panel } from '@app/shared/ui/panel/panel';
import { downloadCsv } from '@app/shared/utils/csv';
import { packCircles } from '@app/shared/utils/pack-circles';

const SIZE = 400;
const PADDING = 6;
/** Radius per √share, so a bubble's *area* is proportional to its share. */
const RADIUS_PER_ROOT_SHARE = 15;

type BrandsAction = 'download' | 'reports';

@Component({
  selector: 'app-top-brands-chart',
  imports: [Panel, ChartMenu],
  templateUrl: './top-brands-chart.html',
  styleUrl: './top-brands-chart.scss',
})
export class TopBrandsChart {
  /** The best-selling brands, biggest first. */
  readonly brands = input<readonly BrandShare[]>([]);

  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  protected readonly menuActions: readonly MenuAction<BrandsAction>[] = [
    { id: 'download', label: 'Download CSV', icon: 'download' },
    { id: 'reports', label: 'View reports', icon: 'reports' },
  ];

  protected readonly size = SIZE;
  protected readonly hovered = signal<string | null>(null);

  protected readonly bubbles = computed(() => {
    const brands = this.brands();
    if (brands.length === 0) {
      return [];
    }
    const radii = brands.map((b) => Math.sqrt(Math.max(b.share, 1)) * RADIUS_PER_ROOT_SHARE);
    const packed = packCircles(radii, -6);

    // Fit the whole cluster into the square viewBox and centre it.
    const minX = Math.min(...packed.map((c) => c.x - c.r));
    const maxX = Math.max(...packed.map((c) => c.x + c.r));
    const minY = Math.min(...packed.map((c) => c.y - c.r));
    const maxY = Math.max(...packed.map((c) => c.y + c.r));
    const scale = Math.min(
      (SIZE - PADDING * 2) / (maxX - minX),
      (SIZE - PADDING * 2) / (maxY - minY),
    );
    const offsetX = (SIZE - (maxX - minX) * scale) / 2 - minX * scale;
    const offsetY = (SIZE - (maxY - minY) * scale) / 2 - minY * scale;

    return brands.map((brand, i) => {
      const r = packed[i].r * scale;
      return {
        ...brand,
        cx: packed[i].x * scale + offsetX,
        cy: packed[i].y * scale + offsetY,
        r,
        fontSize: Math.max(9, Math.min(15, r * 0.19)),
      };
    });
  });

  protected onAction(action: BrandsAction): void {
    if (action === 'download') {
      downloadCsv('top-brands.csv', [
        ['Brand', 'Orders', 'Share (%)'],
        ...this.brands().map((b) => [b.name, b.orders, b.share]),
      ]);
      this.toast.show('Top brands downloaded');
    } else {
      void this.router.navigateByUrl('/reports');
    }
  }
}
