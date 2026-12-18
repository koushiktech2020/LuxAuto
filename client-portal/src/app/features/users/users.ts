import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { finalize } from 'rxjs';
import { apiErrorCode, apiErrorSummary, apiFieldProblems } from '@app/core/api/api-response';
import { liveResource, pagedResource } from '@app/core/api/resources';
import { ToastService } from '@app/core/services/toast';
import { Icon } from '@app/shared/icons/icon';
import { ConfirmDialog } from '@app/shared/ui/confirm-dialog/confirm-dialog';
import { DataTable } from '@app/shared/ui/data-table/data-table';
import { PageToolbar } from '@app/shared/ui/page-toolbar/page-toolbar';
import { StatCard } from '@app/shared/ui/stat-card/stat-card';
import { csvFileName, downloadCsv, tableToCsvRows } from '@app/shared/utils/csv';
import { AddUserDialog } from '@app/features/users/add-user-dialog/add-user-dialog';
import { UsersApi } from '@app/features/users/users.api';
import {
  AppUser,
  USER_COLUMNS,
  USER_STATUSES,
  USER_TONES,
  UserDraft,
} from '@app/features/users/users.data';

/** The fields of the form that differ from the saved user: all that needs to be sent. */
function changesTo(user: AppUser, draft: UserDraft): Partial<UserDraft> {
  const changes: Partial<UserDraft> = {};
  if (draft.name !== user.name) changes.name = draft.name;
  if (draft.email.toLowerCase() !== user.email.toLowerCase()) changes.email = draft.email;
  if (draft.role !== user.role) changes.role = draft.role;
  if (draft.status !== user.status) changes.status = draft.status;
  return changes;
}

@Component({
  selector: 'app-users',
  imports: [PageToolbar, StatCard, DataTable, Icon, AddUserDialog, ConfirmDialog],
  template: `
    <div class="page">
      <app-page-toolbar subtitle="Manage buyers, sellers and dealers on the platform.">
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
          <app-icon name="plus" [size]="15" /> Add user
        </button>
      </app-page-toolbar>

      <section class="stats-row" aria-label="User summary">
        @for (card of stats.value() ?? []; track card.id) {
          <app-stat-card [card]="card" />
        }
      </section>

      <app-data-table
        title="All users"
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

    <app-add-user-dialog
      [open]="dialogOpen()"
      [takenEmails]="takenEmails()"
      [user]="editing()"
      [saving]="saving()"
      (save)="saveUser($event)"
      (cancel)="closeDialog()"
    />

    <app-confirm-dialog
      title="Delete this user?"
      [message]="deleteMessage()"
      confirmLabel="Yes, delete"
      cancelLabel="Keep user"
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
export class Users {
  private readonly api = inject(UsersApi);
  protected readonly toast = inject(ToastService);

  /** Bumped to fetch everything on the page again: after a change, or by the Refresh button. */
  private readonly reloads = signal(0);

  private readonly table = viewChild<DataTable<AppUser>>(DataTable);

  protected readonly list = pagedResource(
    (request) => this.api.list(request),
    this.reloads,
    (error) =>
      this.toast.error(apiErrorSummary(error, 'The users could not be loaded.'), {
        title: 'Users',
      }),
  );

  protected readonly stats = liveResource(
    () => this.api.stats(),
    this.reloads,
    (error) =>
      this.toast.error(apiErrorSummary(error, 'The summary could not be loaded.'), {
        title: 'User summary',
      }),
  );

  protected readonly refreshing = computed(() => this.list.loading() || this.stats.loading());

  protected readonly columns = USER_COLUMNS;
  protected readonly statuses = USER_STATUSES;
  protected readonly tones = USER_TONES;

  protected readonly adding = signal(false);
  /** The user open in the edit form, if any. */
  protected readonly editing = signal<AppUser | null>(null);
  protected readonly dialogOpen = computed(() => this.adding() || this.editing() !== null);
  /** True while a create or update request is in flight. */
  protected readonly saving = signal(false);
  protected readonly exporting = signal(false);

  /** Addresses the server has refused as already registered, so the form can mark the field. */
  protected readonly takenEmails = signal<readonly string[]>([]);

  /** The user waiting for a delete confirmation, if any. */
  protected readonly deleting = signal<AppUser | null>(null);
  protected readonly deleteMessage = computed(() => {
    const user = this.deleting();
    return user ? `${user.name} (${user.email}) will be removed. This can't be undone.` : '';
  });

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
        next: (users) => {
          downloadCsv(csvFileName('users'), tableToCsvRows(users, USER_COLUMNS));
          this.toast.success(`${users.length} users saved as CSV.`, { title: 'Users exported' });
        },
        error: (error: unknown) =>
          this.toast.error(apiErrorSummary(error, 'The users could not be exported.'), {
            title: 'Export failed',
          }),
      });
  }

  protected saveUser(draft: UserDraft): void {
    const original = this.editing();

    if (original) {
      const changes = changesTo(original, draft);
      if (Object.keys(changes).length === 0) {
        // Nothing was changed, so there is nothing to send.
        this.closeDialog();
        return;
      }
      this.send(this.api.update(original.id, changes), draft, true);
    } else {
      this.send(this.api.create(draft), draft, false);
    }
  }

  private send(request: ReturnType<UsersApi['create']>, draft: UserDraft, isEdit: boolean): void {
    this.saving.set(true);
    request.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: (user) => {
        this.toast.success(
          isEdit
            ? `${user.name}'s account has been updated.`
            : `${user.name} was added as a ${user.role.toLowerCase()}.`,
          { title: isEdit ? 'User updated' : 'User added' },
        );
        this.closeDialog();
        if (!isEdit) {
          // A new account goes to the top; clear any search or filter that would hide it.
          this.table()?.reset();
        }
        this.reload();
      },
      // The form stays open with what was typed, so the problem can be fixed and resent.
      error: (error: unknown) => {
        const emailTaken =
          apiErrorCode(error) === 'CONFLICT' &&
          apiFieldProblems(error).some((problem) => problem.path === 'email');
        if (emailTaken) {
          // Shown on the email field itself ("already registered"), so no toast on top of it.
          this.takenEmails.update((list) => [...list, draft.email]);
          return;
        }
        this.toast.error(apiErrorSummary(error), {
          title: isEdit ? 'Could not update the user' : 'Could not add the user',
        });
      },
    });
  }

  protected confirmDelete(): void {
    const user = this.deleting();
    if (!user) {
      return;
    }
    this.api.remove(user.id).subscribe({
      next: () => {
        this.toast.success(`${user.name} was removed.`, { title: 'User deleted' });
        this.deleting.set(null);
        this.reload();
      },
      error: (error: unknown) => {
        // e.g. 409: the user has orders and cannot be deleted.
        this.toast.error(apiErrorSummary(error), { title: 'Could not delete the user' });
        this.deleting.set(null);
      },
    });
  }

  protected closeDialog(): void {
    this.adding.set(false);
    this.editing.set(null);
    this.takenEmails.set([]);
  }
}
