import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { finalize } from 'rxjs';
import { apiErrorSummary } from '@app/core/api/api-response';
import { liveResource, pagedResource } from '@app/core/api/resources';
import { ToastService } from '@app/core/services/toast';
import { Icon } from '@app/shared/icons/icon';
import { DataTable } from '@app/shared/ui/data-table/data-table';
import { PageToolbar } from '@app/shared/ui/page-toolbar/page-toolbar';
import { StatCard } from '@app/shared/ui/stat-card/stat-card';
import { csvFileName, downloadCsv, tableToCsvRows } from '@app/shared/utils/csv';
import { TransactionsApi } from '@app/features/transactions/transactions.api';
import {
  TRANSACTION_COLUMNS,
  TRANSACTION_STATUSES,
  TRANSACTION_TONES,
  Transaction,
} from '@app/features/transactions/transactions.data';

@Component({
  selector: 'app-transactions',
  imports: [PageToolbar, StatCard, DataTable, Icon],
  template: `
    <div class="page">
      <app-page-toolbar subtitle="Payments, deposits, refunds and commissions in one ledger.">
        <button type="button" class="btn" [disabled]="refreshing()" (click)="refresh()">
          <span class="spin-slot" [class.spin]="refreshing()">
            <app-icon name="refresh" [size]="15" />
          </span>
          Refresh
        </button>
        <button type="button" class="btn" [disabled]="exporting()" (click)="exportCsv()">
          <app-icon name="download" [size]="15" /> {{ exporting() ? 'Exporting…' : 'Export' }}
        </button>
      </app-page-toolbar>

      <section class="stats-row" aria-label="Transaction summary">
        @for (card of stats.value() ?? []; track card.id) {
          <app-stat-card [card]="card" />
        }
      </section>

      <app-data-table
        title="Ledger"
        [rows]="list.rows()"
        [total]="list.total()"
        [loading]="list.loading()"
        [columns]="columns"
        [searchable]="true"
        [filterValues]="statuses"
        [tones]="tones"
        (requestChange)="list.request.set($event)"
      />
    </div>
  `,
  styles: `
    .spin-slot {
      display: inline-grid;
    }
  `,
})
export class Transactions {
  private readonly api = inject(TransactionsApi);
  protected readonly toast = inject(ToastService);

  /** Bumped to fetch everything on the page again, by the Refresh button. */
  private readonly reloads = signal(0);

  private readonly table = viewChild<DataTable<Transaction>>(DataTable);

  protected readonly list = pagedResource(
    (request) => this.api.list(request),
    this.reloads,
    (error) =>
      this.toast.error(apiErrorSummary(error, 'The ledger could not be loaded.'), {
        title: 'Ledger',
      }),
  );

  protected readonly stats = liveResource(
    () => this.api.stats(),
    this.reloads,
    (error) =>
      this.toast.error(apiErrorSummary(error, 'The summary could not be loaded.'), {
        title: 'Transaction summary',
      }),
  );

  protected readonly refreshing = computed(() => this.list.loading() || this.stats.loading());
  protected readonly exporting = signal(false);

  protected readonly columns = TRANSACTION_COLUMNS;
  protected readonly statuses = TRANSACTION_STATUSES;
  protected readonly tones = TRANSACTION_TONES;

  /** Back to the start: no search, no filter, first page, and everything fetched fresh. */
  protected refresh(): void {
    this.table()?.reset();
    this.reloads.update((count) => count + 1);
  }

  protected exportCsv(): void {
    this.exporting.set(true);
    this.api
      .all()
      .pipe(finalize(() => this.exporting.set(false)))
      .subscribe({
        next: (transactions) => {
          downloadCsv(csvFileName('ledger'), tableToCsvRows(transactions, TRANSACTION_COLUMNS));
          this.toast.success(`${transactions.length} transactions saved as CSV.`, {
            title: 'Ledger exported',
          });
        },
        error: (error: unknown) =>
          this.toast.error(apiErrorSummary(error, 'The ledger could not be exported.'), {
            title: 'Export failed',
          }),
      });
  }
}
