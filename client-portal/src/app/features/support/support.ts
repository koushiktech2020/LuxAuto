import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { catchError, finalize, of } from 'rxjs';
import { apiErrorSummary } from '@app/core/api/api-response';
import { liveResource, pagedResource } from '@app/core/api/resources';
import { ToastService } from '@app/core/services/toast';
import { Icon } from '@app/shared/icons/icon';
import { Badge } from '@app/shared/ui/badge/badge';
import { ConfirmDialog } from '@app/shared/ui/confirm-dialog/confirm-dialog';
import { DataTable } from '@app/shared/ui/data-table/data-table';
import { PageToolbar } from '@app/shared/ui/page-toolbar/page-toolbar';
import { Panel } from '@app/shared/ui/panel/panel';
import { StatCard } from '@app/shared/ui/stat-card/stat-card';
import { SupportApi } from '@app/features/support/support.api';
import { TicketDialog } from '@app/features/support/ticket-dialog/ticket-dialog';
import {
  TICKET_COLUMNS,
  TICKET_STATUSES,
  TICKET_TONES,
  Ticket,
  TicketDraft,
} from '@app/features/support/support.data';

/** The fields of the form that differ from the saved ticket: all that needs to be sent. */
function changesTo(ticket: Ticket, draft: TicketDraft): Partial<TicketDraft> {
  const changes: Partial<TicketDraft> = {};
  if (draft.subject !== ticket.subject) changes.subject = draft.subject;
  if (draft.requester !== ticket.requester) changes.requester = draft.requester;
  if (draft.priority !== ticket.priority) changes.priority = draft.priority;
  if (draft.status !== ticket.status) changes.status = draft.status;
  if (draft.description !== (ticket.description ?? '')) changes.description = draft.description;
  return changes;
}

@Component({
  selector: 'app-support',
  imports: [Icon, Badge, ConfirmDialog, DataTable, PageToolbar, Panel, StatCard, TicketDialog],
  templateUrl: './support.html',
  styleUrl: './support.scss',
})
export class Support {
  private readonly api = inject(SupportApi);
  protected readonly toast = inject(ToastService);

  /** Bumped to fetch everything on the page again: after a change, or by the Refresh button. */
  private readonly reloads = signal(0);

  private readonly table = viewChild<DataTable<Ticket>>(DataTable);

  protected readonly list = pagedResource(
    (request) => this.api.tickets(request),
    this.reloads,
    (error) =>
      this.toast.error(apiErrorSummary(error, 'The tickets could not be loaded.'), {
        title: 'Tickets',
      }),
  );

  protected readonly stats = liveResource(
    () => this.api.stats(),
    this.reloads,
    (error) =>
      this.toast.error(apiErrorSummary(error, 'The summary could not be loaded.'), {
        title: 'Support summary',
      }),
  );

  protected readonly channelList = liveResource(
    () => this.api.channels(),
    this.reloads,
    (error) =>
      this.toast.error(apiErrorSummary(error, 'The contact channels could not be loaded.'), {
        title: 'Contact channels',
      }),
  );

  /**
   * The customers the form suggests, fetched once the form is first opened. They are only a
   * convenience (anyone can be typed in), so a failure, such as no access to Users, is silent.
   */
  private readonly formOpens = signal(0);
  protected readonly requesters = liveResource(
    () => this.api.requesters().pipe(catchError(() => of([]))),
    this.formOpens,
    undefined,
    computed(() => this.formOpens() > 0),
  );

  protected readonly refreshing = computed(
    () => this.list.loading() || this.stats.loading() || this.channelList.loading(),
  );

  protected readonly columns = TICKET_COLUMNS;
  protected readonly statuses = TICKET_STATUSES;
  protected readonly tones = TICKET_TONES;

  protected readonly creating = signal(false);
  /** The ticket open in the edit form, if any. */
  protected readonly editing = signal<Ticket | null>(null);
  protected readonly dialogOpen = computed(() => this.creating() || this.editing() !== null);
  /** True while a create or update request is in flight. */
  protected readonly saving = signal(false);

  /** The ticket waiting for a delete confirmation, if any. */
  protected readonly deleting = signal<Ticket | null>(null);
  protected readonly deleteMessage = computed(() => {
    const ticket = this.deleting();
    return ticket
      ? `${ticket.number} “${ticket.subject}” will be removed. This can't be undone.`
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

  protected openEdit(ticket: Ticket): void {
    this.formOpens.update((count) => count + 1);
    this.editing.set(ticket);
  }

  protected saveTicket(draft: TicketDraft): void {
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

  private send(request: ReturnType<SupportApi['create']>, isEdit: boolean): void {
    this.saving.set(true);
    request.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: (ticket) => {
        this.toast.success(
          isEdit
            ? `${ticket.number} has been updated.`
            : `${ticket.number} was opened for ${ticket.requester}.`,
          { title: isEdit ? 'Ticket updated' : 'Ticket created' },
        );
        this.closeDialog();
        if (!isEdit) {
          // A new ticket goes to the top; clear any search or filter that would hide it.
          this.table()?.reset();
        }
        this.reload();
      },
      // The form stays open with what was typed, so the problem can be fixed and resent.
      error: (error: unknown) =>
        this.toast.error(apiErrorSummary(error), {
          title: isEdit ? 'Could not update the ticket' : 'Could not create the ticket',
        }),
    });
  }

  protected confirmDelete(): void {
    const ticket = this.deleting();
    if (!ticket) {
      return;
    }
    this.api.remove(ticket.id).subscribe({
      next: () => {
        this.toast.success(`${ticket.number} was removed.`, { title: 'Ticket deleted' });
        this.deleting.set(null);
        this.reload();
      },
      error: (error: unknown) => {
        this.toast.error(apiErrorSummary(error), { title: 'Could not delete the ticket' });
        this.deleting.set(null);
      },
    });
  }

  protected closeDialog(): void {
    this.creating.set(false);
    this.editing.set(null);
  }
}
