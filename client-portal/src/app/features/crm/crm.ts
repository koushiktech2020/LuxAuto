import { CurrencyPipe } from '@angular/common';
import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  afterRenderEffect,
  computed,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { finalize } from 'rxjs';
import { apiErrorSummary } from '@app/core/api/api-response';
import { liveResource } from '@app/core/api/resources';
import { ToastService } from '@app/core/services/toast';
import { Icon } from '@app/shared/icons/icon';
import { Avatar } from '@app/shared/ui/avatar/avatar';
import { Badge, BadgeTone } from '@app/shared/ui/badge/badge';
import { ConfirmDialog } from '@app/shared/ui/confirm-dialog/confirm-dialog';
import { PageToolbar } from '@app/shared/ui/page-toolbar/page-toolbar';
import { StatCard } from '@app/shared/ui/stat-card/stat-card';
import { toDateInput } from '@app/shared/utils/date';
import { AddLeadDialog } from '@app/features/crm/add-lead-dialog/add-lead-dialog';
import { ColumnDrag } from '@app/features/crm/column-drag';
import { CrmApi } from '@app/features/crm/crm.api';
import { LeadDraft, NewLead, Stage } from '@app/features/crm/crm.data';
import { DropTarget, FlipAnimator, LeadDrag } from '@app/features/crm/lead-drag';

/** One thing in a column while dragging: a lead card, or the placeholder for the dragged one. */
interface ColumnItem {
  key: NewLead | 'slot';
  entry: NewLead | null;
}

/** A column as drawn: a stage with its cards, or the placeholder for the column being dragged. */
interface ColumnView {
  name: string;
  tone: BadgeTone;
  entries: readonly NewLead[];
  total: number;
  items: ColumnItem[];
  placeholder: boolean;
}

/** Name given to the placeholder column; no real stage uses it. */
const COLUMN_SLOT = 'slot';

/** The fields of the form that differ from the saved lead: all that needs to be sent. */
function changesTo(entry: NewLead, stageId: string, draft: LeadDraft): Partial<LeadDraft> {
  const { lead } = entry;
  const changes: Partial<LeadDraft> = {};
  if (draft.name !== lead.name) changes.name = draft.name;
  if (draft.car !== lead.car) changes.car = draft.car;
  if (draft.value !== lead.value) changes.value = draft.value;
  if (draft.note !== lead.note) changes.note = draft.note;
  if (draft.stageId !== stageId) changes.stageId = draft.stageId;

  // Compare dates by day: the form only has a day, the server keeps a moment.
  const before = lead.followUpAt ? toDateInput(new Date(lead.followUpAt)) : null;
  const after = draft.followUpAt ? toDateInput(new Date(draft.followUpAt)) : null;
  if (before !== after) changes.followUpAt = draft.followUpAt;
  return changes;
}

@Component({
  selector: 'app-crm',
  imports: [CurrencyPipe, Icon, Avatar, Badge, PageToolbar, StatCard, AddLeadDialog, ConfirmDialog],
  templateUrl: './crm.html',
  styleUrl: './crm.scss',
})
export class Crm {
  private readonly api = inject(CrmApi);
  protected readonly toast = inject(ToastService);

  /** Bumped to fetch the whole board again: after a change to a lead, or by Refresh. */
  private readonly reloads = signal(0);
  /** Bumped when only the numbers changed (a card moved), so the board is left as it is. */
  private readonly statsReloads = signal(0);

  protected readonly board = liveResource(
    () => this.api.board(),
    this.reloads,
    (error) =>
      this.toast.error(apiErrorSummary(error, 'The pipeline could not be loaded.'), {
        title: 'Pipeline',
      }),
  );

  protected readonly stats = liveResource(
    () => this.api.stats(),
    computed(() => this.reloads() + this.statsReloads()),
    (error) =>
      this.toast.error(apiErrorSummary(error, 'The summary could not be loaded.'), {
        title: 'CRM summary',
      }),
  );

  /** The form's lists (car suggestions) are only fetched once the form is first opened. */
  private readonly formOpens = signal(0);
  protected readonly cars = liveResource(
    () => this.api.carSuggestions(),
    this.formOpens,
    (error) =>
      this.toast.error(apiErrorSummary(error, 'The car suggestions could not be loaded.'), {
        title: 'Lead form',
      }),
    computed(() => this.formOpens() > 0),
  );

  /** The columns as the server has them (name, colour, id); their leads live in `entries`. */
  private readonly stageDefs = computed<readonly Stage[]>(() => this.board.value() ?? []);

  /**
   * Every lead with its column's name. It starts from the server's board and then changes
   * straight away as cards are dragged (the server is told afterwards), so moves feel instant.
   * A fresh board from the server replaces it.
   */
  private readonly entries = linkedSignal<Stage[] | undefined, readonly NewLead[]>({
    source: this.board.value,
    computation: (board) =>
      (board ?? []).flatMap((stage) => stage.leads.map((lead) => ({ stage: stage.name, lead }))),
  });

  /** Left-to-right order of the columns, by stage name; dragging a column header changes it. */
  private readonly order = linkedSignal<Stage[] | undefined, readonly string[]>({
    source: this.board.value,
    computation: (board) => (board ?? []).map((stage) => stage.name),
  });

  protected readonly adding = signal(false);
  /** The lead open in the edit form, if any. */
  protected readonly editing = signal<NewLead | null>(null);
  protected readonly dialogOpen = computed(() => this.adding() || this.editing() !== null);
  /** True while a create or update request is in flight. */
  protected readonly saving = signal(false);

  /** The columns the form can put a lead in, left to right. */
  protected readonly stageChoices = computed(() =>
    this.stages().map(({ id, name }) => ({ id, name })),
  );

  /** The lead waiting for a delete confirmation, if any. */
  protected readonly deleting = signal<NewLead | null>(null);
  protected readonly deleteMessage = computed(() => {
    const entry = this.deleting();
    return entry
      ? `${entry.lead.name} (${entry.lead.car}) will be removed from “${entry.stage}”. This can't be undone.`
      : '';
  });

  /** Stage columns, in their current order, with their leads and totals worked out. */
  protected readonly stages = computed(() => {
    const order = this.order();
    return [...this.stageDefs()]
      .sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name))
      .map((stage) => {
        const entries = this.entries().filter((entry) => entry.stage === stage.name);
        return {
          ...stage,
          entries,
          total: entries.reduce((sum, entry) => sum + entry.lead.value, 0),
        };
      });
  });

  protected readonly refreshing = computed(() => this.board.loading() || this.stats.loading());

  /** The lead being dragged, where it would land, and how tall its placeholder must be. */
  protected readonly dragging = signal<NewLead | null>(null);
  protected readonly target = signal<DropTarget | null>(null);
  protected readonly slotHeight = signal(0);

  /** The column being dragged and where it would land among the other columns. */
  protected readonly draggingStage = signal<string | null>(null);
  protected readonly stageTarget = signal(0);

  /**
   * The columns as drawn: a dragged card or column is lifted out and a placeholder takes its
   * place.
   */
  protected readonly view = computed(() => {
    const dragged = this.dragging();
    const target = this.target();
    const draggedStage = this.draggingStage();
    const columns: ColumnView[] = this.stages()
      .filter((stage) => stage.name !== draggedStage)
      .map((stage) => {
        const items: ColumnItem[] = stage.entries
          .filter((entry) => entry !== dragged)
          .map((entry) => ({ key: entry, entry }));
        if (dragged && target?.stage === stage.name) {
          items.splice(Math.min(target.index, items.length), 0, { key: 'slot', entry: null });
        }
        return { ...stage, items, placeholder: false };
      });
    if (draggedStage) {
      columns.splice(Math.min(this.stageTarget(), columns.length), 0, {
        name: COLUMN_SLOT,
        tone: 'neutral',
        entries: [],
        total: 0,
        items: [],
        placeholder: true,
      });
    }
    return columns;
  });

  private readonly board$ = viewChild<ElementRef<HTMLElement>>('board');
  private readonly injector = inject(Injector);
  private readonly flip = new FlipAnimator();

  protected readonly drag = new LeadDrag({
    board: () => this.board$()?.nativeElement,
    allowed: () => !this.dialogOpen() && this.deleting() === null && this.draggingStage() === null,
    start: (entry, height) => {
      const index = this.entries()
        .filter((item) => item.stage === entry.stage)
        .indexOf(entry);
      const origin = { stage: entry.stage, index };
      this.slotHeight.set(height);
      this.dragging.set(entry);
      this.target.set(origin);
      return origin;
    },
    move: (target) => this.target.set(target),
    drop: (entry, target) => {
      this.dragging.set(null);
      this.target.set(null);
      this.moveLead(entry, target);
    },
    cancel: () => {
      this.dragging.set(null);
      this.target.set(null);
    },
    afterRender: (fn) => afterNextRender(fn, { injector: this.injector }),
  });

  protected readonly columnDrag = new ColumnDrag({
    board: () => this.board$()?.nativeElement,
    allowed: () => !this.dialogOpen() && this.deleting() === null && this.dragging() === null,
    start: (stage) => {
      const index = this.order().indexOf(stage);
      this.draggingStage.set(stage);
      this.stageTarget.set(index);
      return index;
    },
    move: (index) => this.stageTarget.set(index),
    drop: (stage, index) => {
      this.draggingStage.set(null);
      this.moveStage(stage, index);
    },
    cancel: () => this.draggingStage.set(null),
    afterRender: (fn) => afterNextRender(fn, { injector: this.injector }),
  });

  constructor() {
    // Cards that end up somewhere new (after a drop, add or delete) slide there.
    afterRenderEffect(() => {
      this.view();
      const board = this.board$()?.nativeElement;
      if (board) {
        this.flip.run(board);
      }
    });

    const onResize = () => this.flip.reset();
    window.addEventListener('resize', onResize);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('resize', onResize);
      this.drag.destroy();
      this.columnDrag.destroy();
    });
  }

  /** Back to what the server has: cancels anything not yet saved and fetches everything again. */
  protected refresh(): void {
    this.reload();
  }

  private reload(): void {
    this.reloads.update((count) => count + 1);
  }

  /** The numbers (open leads, pipeline value, conversion) changed, but the board is as it should be. */
  private reloadStats(): void {
    this.statsReloads.update((count) => count + 1);
  }

  protected openNew(): void {
    this.formOpens.update((count) => count + 1);
    this.adding.set(true);
  }

  protected openEdit(entry: NewLead): void {
    this.formOpens.update((count) => count + 1);
    this.editing.set(entry);
  }

  private stageNamed(name: string): Stage | undefined {
    return this.stageDefs().find((stage) => stage.name === name);
  }

  /**
   * Puts a dragged column at `index` among the other columns: on screen at once, then saved. If
   * the server refuses, the board is fetched again so the screen shows what is really stored.
   */
  private moveStage(stage: string, index: number): void {
    const rest = this.order().filter((name) => name !== stage);
    rest.splice(Math.min(index, rest.length), 0, stage);
    this.order.set(rest);

    const ids = rest.flatMap((name) => this.stageNamed(name)?.id ?? []);
    this.api.reorderStages(ids).subscribe({
      error: (error: unknown) => {
        this.toast.error(apiErrorSummary(error, 'The column order could not be saved.'), {
          title: 'Pipeline',
        });
        this.reload();
      },
    });
  }

  /**
   * Puts a dragged lead into `target.stage` at `target.index` (among that stage's other cards):
   * on screen at once, then saved. If the server refuses, the board is fetched again.
   */
  private moveLead(entry: NewLead, target: DropTarget): void {
    const list = this.entries();
    const sameStage = entry.stage === target.stage;
    if (
      sameStage &&
      list.filter((item) => item.stage === entry.stage).indexOf(entry) === target.index
    ) {
      return;
    }
    const rest = list.filter((item) => item !== entry);
    const inStage = rest.filter((item) => item.stage === target.stage);
    const before = inStage[target.index];
    const at = before
      ? rest.indexOf(before)
      : inStage.length
        ? rest.indexOf(inStage[inStage.length - 1]) + 1
        : rest.length;
    const moved: NewLead = { stage: target.stage, lead: entry.lead };
    this.entries.set([...rest.slice(0, at), moved, ...rest.slice(at)]);

    const stage = this.stageNamed(target.stage);
    if (!stage) {
      return;
    }
    this.api.moveLead(entry.lead.id, stage.id, target.index).subscribe({
      next: () => {
        if (!sameStage) {
          this.toast.success(`${entry.lead.name} moved to “${target.stage}”.`, {
            title: 'Lead moved',
          });
        }
        this.reloadStats();
      },
      error: (error: unknown) => {
        this.toast.error(apiErrorSummary(error, 'The lead could not be moved.'), {
          title: 'Lead not moved',
        });
        this.reload();
      },
    });
  }

  protected saveLead(draft: LeadDraft): void {
    const original = this.editing();
    this.saving.set(true);

    let request;
    if (original) {
      const current = this.stageNamed(original.stage);
      const changes = changesTo(original, current?.id ?? draft.stageId, draft);
      if (Object.keys(changes).length === 0) {
        // Nothing was changed, so there is nothing to send.
        this.saving.set(false);
        this.closeDialog();
        return;
      }
      request = this.api.updateLead(original.lead.id, changes);
    } else {
      request = this.api.createLead(draft);
    }

    request.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: (lead) => {
        const stageName = this.stageDefs().find((stage) => stage.id === lead.stageId)?.name;
        this.toast.success(
          original
            ? `${lead.name} has been updated.`
            : `${lead.name} was added to “${stageName ?? 'the pipeline'}”.`,
          { title: original ? 'Lead updated' : 'Lead added' },
        );
        this.closeDialog();
        this.reload();
      },
      // The form stays open with what was typed, so the problem can be fixed and resent.
      error: (error: unknown) =>
        this.toast.error(apiErrorSummary(error), {
          title: original ? 'Could not update the lead' : 'Could not add the lead',
        }),
    });
  }

  protected confirmDelete(): void {
    const entry = this.deleting();
    if (!entry) {
      return;
    }
    this.api.removeLead(entry.lead.id).subscribe({
      next: () => {
        this.toast.success(`${entry.lead.name} was removed from the pipeline.`, {
          title: 'Lead deleted',
        });
        this.deleting.set(null);
        this.reload();
      },
      error: (error: unknown) => {
        this.toast.error(apiErrorSummary(error), { title: 'Could not delete the lead' });
        this.deleting.set(null);
      },
    });
  }

  protected closeDialog(): void {
    this.adding.set(false);
    this.editing.set(null);
  }
}
