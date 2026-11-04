import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { apiErrorSummary } from '@app/core/api/api-response';
import { liveResource } from '@app/core/api/resources';
import { GrowthPeriod, UserGrowth } from '@app/core/models/dashboard.models';
import { ToastService } from '@app/core/services/toast';
import { Icon } from '@app/shared/icons/icon';
import { PageToolbar } from '@app/shared/ui/page-toolbar/page-toolbar';
import { StatCard } from '@app/shared/ui/stat-card/stat-card';
import { DashboardApi } from '@app/features/dashboard/dashboard.api';
import { SalesTrendChart } from '@app/features/dashboard/components/sales-trend-chart/sales-trend-chart';
import { TopBrandsChart } from '@app/features/dashboard/components/top-brands-chart/top-brands-chart';
import { UserGrowthChart } from '@app/features/dashboard/components/user-growth-chart/user-growth-chart';

/** The growth chart the page opens on, and goes back to on Refresh. */
const FIRST_PERIOD: GrowthPeriod = 'yearly';

@Component({
  selector: 'app-dashboard',
  imports: [Icon, PageToolbar, StatCard, SalesTrendChart, UserGrowthChart, TopBrandsChart],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class Dashboard {
  private readonly api = inject(DashboardApi);
  private readonly toast = inject(ToastService);

  /** Bumped by the Refresh button to fetch everything again. */
  private readonly reloads = signal(0);

  protected readonly period = signal<GrowthPeriod>(FIRST_PERIOD);

  /** The cards and charts, in one round trip. */
  protected readonly overview = liveResource(
    () => this.api.overview(FIRST_PERIOD),
    this.reloads,
    (error) =>
      this.toast.error(apiErrorSummary(error, 'The dashboard could not be loaded.'), {
        title: 'Dashboard',
      }),
  );

  /** The growth chart for another period, fetched on its own when the period changes. */
  private readonly otherGrowth = liveResource(
    ({ period }) => this.api.userGrowth(period),
    computed(() => ({ period: this.period(), reloads: this.reloads() })),
    (error) =>
      this.toast.error(apiErrorSummary(error, 'The growth chart could not be loaded.'), {
        title: 'New user growth',
      }),
    computed(() => this.period() !== FIRST_PERIOD),
  );

  /** The points for the chosen period; the previous ones stay on screen while new ones load. */
  protected readonly growth = linkedSignal<UserGrowth | undefined, UserGrowth | undefined>({
    source: () => {
      const period = this.period();
      const first = this.overview.value()?.userGrowth;
      const other = this.otherGrowth.value();
      return first?.period === period ? first : other?.period === period ? other : undefined;
    },
    computation: (value, previous) => value ?? previous?.value,
  });

  protected readonly stats = computed(() => this.overview.value()?.stats ?? []);
  protected readonly refreshing = computed(
    () => this.overview.loading() || (this.period() !== FIRST_PERIOD && this.otherGrowth.loading()),
  );
  protected readonly growthLoading = computed(
    () => this.growth()?.period !== this.period(),
  );

  /** Back to the start: the first growth period, and everything fetched fresh. */
  protected refresh(): void {
    this.period.set(FIRST_PERIOD);
    this.reloads.update((count) => count + 1);
  }
}
