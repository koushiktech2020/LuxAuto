import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { finalize } from 'rxjs';
import { apiErrorSummary } from '@app/core/api/api-response';
import { liveResource, pagedResource } from '@app/core/api/resources';
import { ToastService } from '@app/core/services/toast';
import { Icon } from '@app/shared/icons/icon';
import { ConfirmDialog } from '@app/shared/ui/confirm-dialog/confirm-dialog';
import { DataTable } from '@app/shared/ui/data-table/data-table';
import { PageToolbar } from '@app/shared/ui/page-toolbar/page-toolbar';
import { StatCard } from '@app/shared/ui/stat-card/stat-card';
import { csvFileName, downloadCsv, tableToCsvRows } from '@app/shared/utils/csv';
import { AddCarDialog } from '@app/features/cars/add-car-dialog/add-car-dialog';
import { CarsApi } from '@app/features/cars/cars.api';
import { CAR_COLUMNS, CAR_STATUSES, CAR_TONES, Car, CarDraft } from '@app/features/cars/cars.data';

@Component({
  selector: 'app-cars',
  imports: [PageToolbar, StatCard, DataTable, Icon, AddCarDialog, ConfirmDialog],
  template: `
    <div class="page">
      <app-page-toolbar subtitle="Browse and manage every vehicle in your inventory.">
        <button type="button" class="btn" [disabled]="refreshing()" (click)="refresh()">
          <span class="spin-slot" [class.spin]="refreshing()">
            <app-icon name="refresh" [size]="15" />
          </span>
          Refresh
        </button>
        <button type="button" class="btn" [disabled]="exporting()" (click)="exportCsv()">
          <app-icon name="download" [size]="15" /> {{ exporting() ? 'Exporting…' : 'Export' }}
        </button>
        <button type="button" class="btn btn-primary" (click)="adding.set(true)">
          <app-icon name="plus" [size]="15" /> Add car
        </button>
      </app-page-toolbar>

      <section class="stats-row" aria-label="Inventory summary">
        @for (card of stats.value() ?? []; track card.id) {
          <app-stat-card [card]="card" />
        }
      </section>

      <app-data-table
        title="Inventory"
        [rows]="list.rows()"
        [total]="list.total()"
        [loading]="list.loading()"
        [columns]="columns"
        [searchable]="true"
        [filterValues]="statuses"
        [tones]="tones"
        [editable]="true"
        [deletable]="true"
        (requestChange)="list.request.set($event)"
        (edit)="editing.set($event)"
        (remove)="deleting.set($event)"
      />
    </div>

    <app-add-car-dialog
      [open]="dialogOpen()"
      [car]="editing()"
      [knownBrands]="brands()"
      [saving]="saving()"
      (save)="saveCar($event)"
      (cancel)="closeDialog()"
    />

    <app-confirm-dialog
      title="Delete this car?"
      [message]="deleteMessage()"
      confirmLabel="Yes, delete"
      cancelLabel="Keep it"
      [open]="deleting() !== null"
      (confirm)="confirmDelete()"
      (cancel)="deleting.set(null)"
    />
  `,
  styles: `
    .spin-slot {
      display: inline-grid;
    }
  `,
})
export class Cars {
  private readonly api = inject(CarsApi);
  protected readonly toast = inject(ToastService);

  /** Bumped to fetch everything on the page again: after a change, or by the Refresh button. */
  private readonly reloads = signal(0);

  private readonly table = viewChild<DataTable<Car>>(DataTable);

  protected readonly list = pagedResource(
    (request) => this.api.list(request),
    this.reloads,
    (error) =>
      this.toast.error(apiErrorSummary(error, 'The inventory could not be loaded.'), {
        title: 'Inventory',
      }),
  );

  protected readonly stats = liveResource(
    () => this.api.stats(),
    this.reloads,
    (error) =>
      this.toast.error(apiErrorSummary(error, 'The summary could not be loaded.'), {
        title: 'Inventory summary',
      }),
  );

  protected readonly refreshing = computed(() => this.list.loading() || this.stats.loading());

  protected readonly columns = CAR_COLUMNS;
  protected readonly statuses = CAR_STATUSES;
  protected readonly tones = CAR_TONES;

  protected readonly adding = signal(false);
  /** The car open in the edit form, if any. */
  protected readonly editing = signal<Car | null>(null);
  protected readonly dialogOpen = computed(() => this.adding() || this.editing() !== null);
  /** True while a create or update request is in flight. */
  protected readonly saving = signal(false);
  protected readonly exporting = signal(false);

  /** The car waiting for a delete confirmation, if any. */
  protected readonly deleting = signal<Car | null>(null);
  protected readonly deleteMessage = computed(() => {
    const car = this.deleting();
    return car
      ? `${car.brand} ${car.name} will be removed from your inventory. This can't be undone.`
      : '';
  });

  /** Brands on the page now, offered as suggestions in the form. */
  protected readonly brands = computed(() => [
    ...new Set(this.list.rows().map((car) => car.brand)),
  ]);

  /** Back to the start: no search, no filter, first page, and everything fetched fresh. */
  protected refresh(): void {
    this.table()?.reset();
    this.reload();
  }

  private reload(): void {
    this.reloads.update((count) => count + 1);
  }

  protected exportCsv(): void {
    this.exporting.set(true);
    this.api
      .all()
      .pipe(finalize(() => this.exporting.set(false)))
      .subscribe({
        next: (cars) => {
          downloadCsv(csvFileName('inventory'), tableToCsvRows(cars, CAR_COLUMNS));
          this.toast.success(`${cars.length} cars saved as CSV.`, { title: 'Inventory exported' });
        },
        error: (error: unknown) =>
          this.toast.error(apiErrorSummary(error, 'The inventory could not be exported.'), {
            title: 'Export failed',
          }),
      });
  }

  protected saveCar(draft: CarDraft): void {
    const original = this.editing();
    this.saving.set(true);

    (original ? this.api.update(original.id, draft) : this.api.create(draft))
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: (car) => {
          this.toast.success(
            original
              ? `${car.brand} ${car.name} has been updated.`
              : `${car.brand} ${car.name} is now in your inventory.`,
            { title: original ? 'Car updated' : 'Car added' },
          );
          this.closeDialog();
          if (!original) {
            // A new listing goes to the top; clear any search or filter that would hide it.
            this.table()?.reset();
          }
          this.reload();
        },
        // The form stays open with what was typed, so the problem can be fixed and resent.
        error: (error: unknown) =>
          this.toast.error(apiErrorSummary(error), {
            title: original ? 'Could not update the car' : 'Could not add the car',
          }),
      });
  }

  protected confirmDelete(): void {
    const car = this.deleting();
    if (!car) {
      return;
    }
    this.api.remove(car.id).subscribe({
      next: () => {
        this.toast.success(`${car.brand} ${car.name} was removed from your inventory.`, {
          title: 'Car deleted',
        });
        this.deleting.set(null);
        this.reload();
      },
      error: (error: unknown) => {
        // e.g. 409: the car already has orders and cannot be deleted.
        this.toast.error(apiErrorSummary(error), { title: 'Could not delete the car' });
        this.deleting.set(null);
      },
    });
  }

  protected closeDialog(): void {
    this.adding.set(false);
    this.editing.set(null);
  }
}
