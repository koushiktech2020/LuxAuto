import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { finalize } from 'rxjs';
import { apiErrorSummary } from '@app/core/api/api-response';
import { liveResource, pagedResource } from '@app/core/api/resources';
import { ToastService } from '@app/core/services/toast';
import { Icon } from '@app/shared/icons/icon';
import { ConfirmDialog } from '@app/shared/ui/confirm-dialog/confirm-dialog';
import { DataTable } from '@app/shared/ui/data-table/data-table';
import { PageToolbar } from '@app/shared/ui/page-toolbar/page-toolbar';
import { Panel } from '@app/shared/ui/panel/panel';
import { ProgressList } from '@app/shared/ui/progress-list/progress-list';
import { StatCard } from '@app/shared/ui/stat-card/stat-card';
import { csvFileName, downloadCsv, tableToCsvRows } from '@app/shared/utils/csv';
import { NewOrderDialog } from '@app/features/orders/new-order-dialog/new-order-dialog';
import { OrdersApi } from '@app/features/orders/orders.api';
import {
  ORDER_COLUMNS,
  ORDER_STATUSES,
  ORDER_TONES,
  Order,
  OrderDraft,
} from '@app/features/orders/orders.data';

/** The fields of the form that differ from the saved order: all that needs to be sent. */
function changesTo(order: Order, draft: OrderDraft): Partial<OrderDraft> {
  const changes: Partial<OrderDraft> = {};
  if (draft.customerId !== order.customerId) changes.customerId = draft.customerId;
  if (draft.carId !== order.carId) changes.carId = draft.carId;
  if (draft.amount !== order.amount) changes.amount = draft.amount;
  if (draft.payment !== order.payment) changes.payment = draft.payment;
  if (draft.status !== order.status) changes.status = draft.status;
  if (draft.channel !== order.channel) changes.channel = draft.channel;
  return changes;
}

@Component({
  selector: 'app-orders',
  imports: [
    PageToolbar,
    StatCard,
    DataTable,
    Panel,
    ProgressList,
    Icon,
    NewOrderDialog,
    ConfirmDialog,
  ],
  template: `
    <div class="page">
      <app-page-toolbar subtitle="Track every order from booking to delivery.">
        <button type="button" class="btn" [disabled]="refreshing()" (click)="refresh()">
          <span class="spin-slot" [class.spin]="refreshing()">
            <app-icon name="refresh" [size]="15" />
          </span>
          Refresh
        </button>
        <button type="button" class="btn" [disabled]="exporting()" (click)="exportCsv()">
          <app-icon name="download" [size]="15" /> {{ exporting() ? 'Exporting…' : 'Export' }}
        </button>
        <button type="button" class="btn btn-primary" (click)="openNew()">
          <app-icon name="plus" [size]="15" /> New order
        </button>
      </app-page-toolbar>

      <section class="stats-row" aria-label="Sales summary">
        @for (card of stats.value() ?? []; track card.id) {
          <app-stat-card [card]="card" />
        }
      </section>

      <div class="split">
        <app-data-table
          title="Recent orders"
          [rows]="list.rows()"
          [total]="list.total()"
          [loading]="list.loading()"
          [columns]="columns"
          [searchable]="true"
          [filterValues]="statuses"
          [tones]="tones"
          [pageSize]="6"
          [editable]="true"
          [deletable]="true"
          (requestChange)="list.request.set($event)"
          (edit)="openEdit($event)"
          (remove)="deleting.set($event)"
        />
        <div class="stack">
          <app-panel title="Sales by channel">
            <app-progress-list [items]="insights.value()?.salesByChannel ?? []" />
          </app-panel>
          <app-panel title="Payment method">
            <app-progress-list [items]="insights.value()?.paymentMix ?? []" />
          </app-panel>
        </div>
      </div>
    </div>

    <app-new-order-dialog
      [open]="dialogOpen()"
      [order]="editing()"
      [customers]="choices.value()?.customers ?? []"
      [cars]="choices.value()?.cars ?? []"
      [saving]="saving()"
      (save)="saveOrder($event)"
      (cancel)="closeDialog()"
    />

    <app-confirm-dialog
      title="Delete this order?"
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
export class Orders {
  private readonly api = inject(OrdersApi);
  protected readonly toast = inject(ToastService);

  /** Bumped to fetch everything on the page again: after a change, or by the Refresh button. */
  private readonly reloads = signal(0);

  private readonly table = viewChild<DataTable<Order>>(DataTable);

  protected readonly list = pagedResource(
    (request) => this.api.list(request),
    this.reloads,
    (error) =>
      this.toast.error(apiErrorSummary(error, 'The orders could not be loaded.'), {
        title: 'Orders',
      }),
  );

  protected readonly stats = liveResource(
    () => this.api.stats(),
    this.reloads,
    (error) =>
      this.toast.error(apiErrorSummary(error, 'The summary could not be loaded.'), {
        title: 'Sales summary',
      }),
  );

  /** "Sales by channel" and "Payment method". */
  protected readonly insights = liveResource(
    () => this.api.insights(),
    this.reloads,
    (error) =>
      this.toast.error(apiErrorSummary(error, 'The sales breakdown could not be loaded.'), {
        title: 'Sales breakdown',
      }),
  );

  /**
   * The customers and cars the form offers. They are only fetched once the form is first opened
   * (and again each time it opens, so a car listed a minute ago is there).
   */
  private readonly formOpens = signal(0);
  protected readonly choices = liveResource(
    () => this.api.choices(),
    this.formOpens,
    (error) =>
      this.toast.error(apiErrorSummary(error, 'The customers and cars could not be loaded.'), {
        title: 'Order form',
      }),
    computed(() => this.formOpens() > 0),
  );

  protected readonly refreshing = computed(
    () => this.list.loading() || this.stats.loading() || this.insights.loading(),
  );

  protected readonly columns = ORDER_COLUMNS;
  protected readonly statuses = ORDER_STATUSES;
  protected readonly tones = ORDER_TONES;

  protected readonly creating = signal(false);
  /** The order open in the edit form, if any. */
  protected readonly editing = signal<Order | null>(null);
  protected readonly dialogOpen = computed(() => this.creating() || this.editing() !== null);
  /** True while a create or update request is in flight. */
  protected readonly saving = signal(false);
  protected readonly exporting = signal(false);

  /** The order waiting for a delete confirmation, if any. */
  protected readonly deleting = signal<Order | null>(null);
  protected readonly deleteMessage = computed(() => {
    const order = this.deleting();
    return order
      ? `${order.number} for ${order.customerName} will be removed. This can't be undone.`
      : '';
  });

  /** Back to the start: no search, no filter, first page, and everything fetched fresh. */
  protected refresh(): void {
    this.table()?.reset();
    this.reload();
  }

  private reload(): void {
    this.reloads.update((count) => count + 1);
  }

  protected openNew(): void {
    this.formOpens.update((count) => count + 1);
    this.creating.set(true);
  }

  protected openEdit(order: Order): void {
    this.formOpens.update((count) => count + 1);
    this.editing.set(order);
  }

  protected exportCsv(): void {
    this.exporting.set(true);
    this.api
      .all()
      .pipe(finalize(() => this.exporting.set(false)))
      .subscribe({
        next: (orders) => {
          downloadCsv(csvFileName('orders'), tableToCsvRows(orders, ORDER_COLUMNS));
          this.toast.success(`${orders.length} orders saved as CSV.`, { title: 'Orders exported' });
        },
        error: (error: unknown) =>
          this.toast.error(apiErrorSummary(error, 'The orders could not be exported.'), {
            title: 'Export failed',
          }),
      });
  }

  protected saveOrder(draft: OrderDraft): void {
    const original = this.editing();

    if (original) {
      const changes = changesTo(original, draft);
      if (Object.keys(changes).length === 0) {
        // Nothing was changed, so there is nothing to send.
        this.closeDialog();
        return;
      }
      this.send(this.api.update(original.id, changes), true);
    } else {
      this.send(this.api.create(draft), false);
    }
  }

  private send(request: ReturnType<OrdersApi['create']>, isEdit: boolean): void {
    this.saving.set(true);
    request.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: (order) => {
        this.toast.success(
          `${order.number} for ${order.customerName} has been ${isEdit ? 'updated' : 'created'}.`,
          { title: isEdit ? 'Order updated' : 'Order created' },
        );
        this.closeDialog();
        if (!isEdit) {
          // A new order goes to the top; clear any search or filter that would hide it.
          this.table()?.reset();
        }
        this.reload();
      },
      // The form stays open with what was typed, so the problem can be fixed and resent.
      error: (error: unknown) =>
        this.toast.error(apiErrorSummary(error), {
          title: isEdit ? 'Could not update the order' : 'Could not create the order',
        }),
    });
  }

  protected confirmDelete(): void {
    const order = this.deleting();
    if (!order) {
      return;
    }
    this.api.remove(order.id).subscribe({
      next: () => {
        this.toast.success(`${order.number} for ${order.customerName} was removed.`, {
          title: 'Order deleted',
        });
        this.deleting.set(null);
        this.reload();
      },
      error: (error: unknown) => {
        this.toast.error(apiErrorSummary(error), { title: 'Could not delete the order' });
        this.deleting.set(null);
      },
    });
  }

  protected closeDialog(): void {
    this.creating.set(false);
    this.editing.set(null);
  }
}
