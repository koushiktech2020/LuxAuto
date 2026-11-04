import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { finalize } from 'rxjs';
import { apiErrorSummary } from '@app/core/api/api-response';
import { liveResource } from '@app/core/api/resources';
import { ToastService } from '@app/core/services/toast';
import { Icon } from '@app/shared/icons/icon';
import { IconName } from '@app/shared/icons/icons';
import { Avatar } from '@app/shared/ui/avatar/avatar';
import { Badge } from '@app/shared/ui/badge/badge';
import { ConfirmDialog } from '@app/shared/ui/confirm-dialog/confirm-dialog';
import { PageToolbar } from '@app/shared/ui/page-toolbar/page-toolbar';
import { Panel } from '@app/shared/ui/panel/panel';
import { ProgressList } from '@app/shared/ui/progress-list/progress-list';
import { Segmented } from '@app/shared/ui/segmented/segmented';
import { StatCard } from '@app/shared/ui/stat-card/stat-card';
import { timeAgo } from '@app/shared/utils/date';
import { ContentApi } from '@app/features/content/content.api';
import {
  CONTENT_FILTERS,
  CONTENT_TONES,
  ContentDraft,
  ContentItem,
  ContentStatus,
  ContentType,
} from '@app/features/content/content.data';
import { NewContentDialog } from '@app/features/content/new-content-dialog/new-content-dialog';

/** The fields of the form that differ from the saved piece: all that needs to be sent. */
function changesTo(item: ContentItem, draft: ContentDraft): Partial<ContentDraft> {
  const changes: Partial<ContentDraft> = {};
  if (draft.title !== item.title) changes.title = draft.title;
  if (draft.type !== item.type) changes.type = draft.type;
  if (draft.author !== item.author) changes.author = draft.author;
  if (draft.status !== item.status) changes.status = draft.status;
  return changes;
}

@Component({
  selector: 'app-content',
  imports: [
    DatePipe,
    DecimalPipe,
    Icon,
    Avatar,
    Badge,
    PageToolbar,
    Panel,
    ConfirmDialog,
    NewContentDialog,
    ProgressList,
    Segmented,
    StatCard,
  ],
  templateUrl: './content.html',
  styleUrl: './content.scss',
})
export class Content {
  private readonly api = inject(ContentApi);
  protected readonly toast = inject(ToastService);

  protected readonly typeIcons: Record<ContentType, IconName> = {
    Banner: 'star',
    'Blog post': 'edit',
    FAQ: 'message',
    'Landing page': 'content',
    Newsletter: 'mail',
  };

  protected readonly filters = CONTENT_FILTERS;
  protected readonly tones = CONTENT_TONES;

  /** Which status the library shows; the server does the filtering. */
  protected readonly filter = signal<'All' | ContentStatus>('All');

  /** Bumped to fetch everything on the page again: after a change, or by the Refresh button. */
  private readonly reloads = signal(0);

  /** The library depends on the status chosen as well as on the reload counter. */
  private readonly libraryKey = computed(() => ({
    status: this.filter(),
    reloads: this.reloads(),
  }));

  protected readonly library = liveResource(
    ({ status }) => this.api.library(status),
    this.libraryKey,
    (error) =>
      this.toast.error(apiErrorSummary(error, 'The content could not be loaded.'), {
        title: 'Content library',
      }),
  );

  protected readonly stats = liveResource(
    () => this.api.stats(),
    this.reloads,
    (error) =>
      this.toast.error(apiErrorSummary(error, 'The summary could not be loaded.'), {
        title: 'Content summary',
      }),
  );

  /** "Content by type". */
  protected readonly insights = liveResource(
    () => this.api.insights(),
    this.reloads,
    (error) =>
      this.toast.error(apiErrorSummary(error, 'The breakdown could not be loaded.'), {
        title: 'Content by type',
      }),
  );

  private readonly mostViewed = liveResource(
    () => this.api.topViewed(),
    this.reloads,
    (error) =>
      this.toast.error(apiErrorSummary(error, 'The most viewed list could not be loaded.'), {
        title: 'Most viewed',
      }),
  );

  protected readonly items = computed(() => this.library.value() ?? []);

  /** A piece nobody has viewed yet is not "most viewed". */
  protected readonly topViewed = computed(() =>
    (this.mostViewed.value() ?? []).filter((item) => item.views > 0),
  );

  /** People who already wrote something, offered as authors in the form. */
  protected readonly authors = computed(() => [
    ...new Set(this.items().map((item) => item.author)),
  ]);

  protected readonly refreshing = computed(
    () =>
      this.library.loading() ||
      this.stats.loading() ||
      this.insights.loading() ||
      this.mostViewed.loading(),
  );

  protected readonly creating = signal(false);
  /** The piece open in the edit form, if any. */
  protected readonly editing = signal<ContentItem | null>(null);
  protected readonly dialogOpen = computed(() => this.creating() || this.editing() !== null);
  /** True while a create or update request is in flight. */
  protected readonly saving = signal(false);

  /** The piece waiting for a delete confirmation, if any. */
  protected readonly deleting = signal<ContentItem | null>(null);
  protected readonly deleteMessage = computed(() => {
    const item = this.deleting();
    return item ? `“${item.title}” will be removed from the library. This can't be undone.` : '';
  });

  protected ago(value: string): string {
    return timeAgo(value);
  }

  /** Back to the start: every status shown, and everything fetched fresh. */
  protected refresh(): void {
    this.filter.set('All');
    this.reload();
  }

  private reload(): void {
    this.reloads.update((count) => count + 1);
  }

  protected saveContent(draft: ContentDraft): void {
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

  private send(request: ReturnType<ContentApi['create']>, isEdit: boolean): void {
    this.saving.set(true);
    request.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: (item) => {
        this.toast.success(
          isEdit
            ? `“${item.title}” has been updated.`
            : `“${item.title}” was saved as ${item.status.toLowerCase()}.`,
          { title: isEdit ? 'Content updated' : 'Content created' },
        );
        this.closeDialog();
        // Show the card even if a status filter would have hidden it.
        this.filter.set('All');
        this.reload();
      },
      // The form stays open with what was typed, so the problem can be fixed and resent.
      error: (error: unknown) =>
        this.toast.error(apiErrorSummary(error), {
          title: isEdit ? 'Could not update the content' : 'Could not create the content',
        }),
    });
  }

  protected confirmDelete(): void {
    const item = this.deleting();
    if (!item) {
      return;
    }
    this.api.remove(item.id).subscribe({
      next: () => {
        this.toast.success(`“${item.title}” was removed.`, { title: 'Content deleted' });
        this.deleting.set(null);
        this.reload();
      },
      error: (error: unknown) => {
        this.toast.error(apiErrorSummary(error), { title: 'Could not delete the content' });
        this.deleting.set(null);
      },
    });
  }

  protected closeDialog(): void {
    this.creating.set(false);
    this.editing.set(null);
  }
}
