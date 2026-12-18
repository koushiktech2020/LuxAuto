import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { finalize } from 'rxjs';
import { apiErrorCode, apiErrorSummary, apiFieldProblems } from '@app/core/api/api-response';
import { liveResource } from '@app/core/api/resources';
import { AuthService } from '@app/core/auth/auth.service';
import { ToastService } from '@app/core/services/toast';
import { Icon } from '@app/shared/icons/icon';
import { Badge } from '@app/shared/ui/badge/badge';
import { ConfirmDialog } from '@app/shared/ui/confirm-dialog/confirm-dialog';
import { DataTable } from '@app/shared/ui/data-table/data-table';
import { PageToolbar } from '@app/shared/ui/page-toolbar/page-toolbar';
import { Panel } from '@app/shared/ui/panel/panel';
import { StatCard } from '@app/shared/ui/stat-card/stat-card';
import { RoleDialog } from '@app/features/roles/role-dialog/role-dialog';
import { RoleChanges, RolesApi, RoleList } from '@app/features/roles/roles.api';
import {
  ACCESS_LABEL,
  ACCESS_TONE,
  Access,
  ModuleKey,
  NEXT_ACCESS,
  ROLE_COLUMNS,
  ROLE_SEARCH_KEYS,
  Role,
  RoleDraft,
} from '@app/features/roles/roles.data';

/** The fields of the form that differ from the saved role: all that needs to be sent. */
function changesTo(role: Role, draft: RoleDraft): RoleChanges {
  const changes: RoleChanges = {};
  if (draft.name !== role.name) changes.name = draft.name;
  if (draft.description !== role.description) changes.description = draft.description;
  if (draft.tone !== role.tone) changes.tone = draft.tone;
  const access: Partial<Record<ModuleKey, Access>> = {};
  for (const key of Object.keys(draft.access) as ModuleKey[]) {
    if (draft.access[key] !== role.access[key]) access[key] = draft.access[key];
  }
  if (Object.keys(access).length > 0) changes.access = access;
  return changes;
}

@Component({
  selector: 'app-roles',
  imports: [Icon, Badge, ConfirmDialog, DataTable, PageToolbar, Panel, RoleDialog, StatCard],
  templateUrl: './roles.html',
  styleUrl: './roles.scss',
})
export class Roles {
  private readonly api = inject(RolesApi);
  private readonly auth = inject(AuthService);
  protected readonly toast = inject(ToastService);

  /** Changing roles needs full access to Settings; with less the page is read-only. */
  protected readonly canEdit = computed(() => this.auth.can('settings', 'full'));

  protected readonly columns = ROLE_COLUMNS;
  protected readonly searchKeys = ROLE_SEARCH_KEYS;
  protected readonly isLocked = (role: Role) => role.locked;
  protected readonly accessLabel = ACCESS_LABEL;
  protected readonly accessTone = ACCESS_TONE;

  /** Bumped to fetch everything on the page again: after a change, or by the Refresh button. */
  private readonly reloads = signal(0);

  private readonly loaded = liveResource(
    () => this.api.list(),
    this.reloads,
    (error) =>
      this.toast.error(apiErrorSummary(error, 'The roles could not be loaded.'), {
        title: 'Roles',
      }),
  );

  protected readonly stats = liveResource(
    () => this.api.stats(),
    this.reloads,
    (error) =>
      this.toast.error(apiErrorSummary(error, 'The summary could not be loaded.'), {
        title: 'Role summary',
      }),
  );

  protected readonly refreshing = computed(() => this.loaded.loading() || this.stats.loading());

  protected readonly modules = computed(() => this.loaded.value()?.modules ?? []);

  /**
   * The roles as the server has them, changed straight away as matrix cells are clicked (the
   * server is told afterwards), so the matrix feels instant. A fresh list replaces it.
   */
  protected readonly roles = linkedSignal<RoleList | undefined, readonly Role[]>({
    source: this.loaded.value,
    computation: (list) => list?.roles ?? [],
  });

  /** Each role's name badge takes the colour chosen for that role. */
  protected readonly roleTones = computed(() =>
    Object.fromEntries(this.roles().map((role) => [role.name, role.tone])),
  );

  protected readonly creating = signal(false);
  /** The role open in the edit form, if any. */
  protected readonly editing = signal<Role | null>(null);
  protected readonly dialogOpen = computed(() => this.creating() || this.editing() !== null);
  /** True while a create or update request is in flight. */
  protected readonly saving = signal(false);

  /** Names the server has refused as already in use, so the form can mark the field. */
  private readonly refusedNames = signal<readonly string[]>([]);

  /** Names other roles already use; the role being edited may keep its own. */
  protected readonly takenNames = computed(() => [
    ...this.roles()
      .filter((role) => role.id !== this.editing()?.id)
      .map((role) => role.name),
    ...this.refusedNames(),
  ]);

  /** The role waiting for a delete confirmation, if any. */
  protected readonly deleting = signal<Role | null>(null);
  protected readonly deleteMessage = computed(() => {
    const role = this.deleting();
    return role ? `${role.name} will be removed. This can't be undone.` : '';
  });

  /** Back to the start: everything fetched fresh, dropping any change not yet saved. */
  protected refresh(): void {
    this.reload();
  }

  private reload(): void {
    this.reloads.update((count) => count + 1);
  }

  /** Clicking a matrix cell steps that role's access None -> View -> Full -> None. */
  protected cycleAccess(role: Role, module: ModuleKey): void {
    if (role.locked || !this.canEdit()) {
      return;
    }
    const next = NEXT_ACCESS[role.access[module]];
    const updated: Role = { ...role, access: { ...role.access, [module]: next } };
    this.roles.update((list) => list.map((item) => (item.id === role.id ? updated : item)));

    this.api.update(role.id, { access: { [module]: next } }).subscribe({
      // The stats do not depend on a single cell, so a success needs nothing more.
      error: (error: unknown) => {
        this.toast.error(apiErrorSummary(error), { title: 'Could not change the access' });
        this.reload(); // put the matrix back as the server has it
      },
    });
  }

  protected saveRole(draft: RoleDraft): void {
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

  private send(request: ReturnType<RolesApi['create']>, draft: RoleDraft, isEdit: boolean): void {
    this.saving.set(true);
    request.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: (role) => {
        this.toast.success(
          isEdit ? `${role.name} has been updated.` : `${role.name} is ready to assign.`,
          { title: isEdit ? 'Role updated' : 'Role created' },
        );
        this.closeDialog();
        this.reload();
      },
      // The form stays open with what was typed, so the problem can be fixed and resent.
      error: (error: unknown) => {
        const nameTaken =
          apiErrorCode(error) === 'CONFLICT' &&
          apiFieldProblems(error).some((problem) => problem.path === 'name');
        if (nameTaken) {
          // Shown on the name field itself, so no toast on top of it.
          this.refusedNames.update((list) => [...list, draft.name]);
          return;
        }
        this.toast.error(apiErrorSummary(error), {
          title: isEdit ? 'Could not update the role' : 'Could not create the role',
        });
      },
    });
  }

  protected confirmDelete(): void {
    const role = this.deleting();
    if (!role) {
      return;
    }
    this.api.remove(role.id).subscribe({
      next: () => {
        this.toast.success(`${role.name} was removed.`, { title: 'Role deleted' });
        this.deleting.set(null);
        this.reload();
      },
      error: (error: unknown) => {
        // e.g. 409: team members still hold the role.
        this.toast.error(apiErrorSummary(error), { title: 'Could not delete the role' });
        this.deleting.set(null);
      },
    });
  }

  protected closeDialog(): void {
    this.creating.set(false);
    this.editing.set(null);
    this.refusedNames.set([]);
  }
}
