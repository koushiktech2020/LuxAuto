import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { finalize } from 'rxjs';
import { apiErrorCode, apiErrorSummary } from '@app/core/api/api-response';
import { liveResource, pagedResource } from '@app/core/api/resources';
import { ToastService } from '@app/core/services/toast';
import { Icon } from '@app/shared/icons/icon';
import { ConfirmDialog } from '@app/shared/ui/confirm-dialog/confirm-dialog';
import { DataTable } from '@app/shared/ui/data-table/data-table';
import { PageToolbar } from '@app/shared/ui/page-toolbar/page-toolbar';
import { Panel } from '@app/shared/ui/panel/panel';
import { StatCard } from '@app/shared/ui/stat-card/stat-card';
import { saveBlob } from '@app/shared/utils/csv';
import { timeAgo } from '@app/shared/utils/date';
import { ScheduleDialog } from '@app/features/reports/schedule-dialog/schedule-dialog';
import { ReportsApi } from '@app/features/reports/reports.api';
import {
  Report,
  ReportFormat,
  SCHEDULE_COLUMNS,
  SCHEDULE_STATUSES,
  SCHEDULE_TONES,
  ScheduleDraft,
  ScheduledReport,
} from '@app/features/reports/reports.data';

/** The fields of the form that differ from the saved schedule: all that needs to be sent. */
function changesTo(entry: ScheduledReport, draft: ScheduleDraft): Partial<ScheduleDraft> {
  const changes: Partial<ScheduleDraft> = {};
  if (draft.name !== entry.name) changes.name = draft.name;
  if (draft.frequency !== entry.frequency) changes.frequency = draft.frequency;
  if (draft.recipients !== entry.recipients) changes.recipients = draft.recipients;
  if (draft.status !== entry.status) changes.status = draft.status;
  if (new Date(draft.nextRunAt).getTime() !== new Date(entry.nextRunAt).getTime()) {
    changes.nextRunAt = draft.nextRunAt;
  }
  return changes;
}

@Component({
  selector: 'app-reports',
  imports: [ConfirmDialog, DatePipe, Icon, DataTable, PageToolbar, Panel, ScheduleDialog, StatCard],
  templateUrl: './reports.html',
  styleUrl: './reports.scss',
})
export class Reports {
  private readonly api = inject(ReportsApi);
  private readonly toast = inject(ToastService);

  /** Bumped to fetch everything on the page again: after a change, or by the Refresh button. */
  private readonly reloads = signal(0);

  private readonly table = viewChild<DataTable<ScheduledReport>>(DataTable);

  protected readonly catalog = liveResource(
    () => this.api.list(),
    this.reloads,
    (error) =>
      this.toast.error(apiErrorSummary(error, 'The reports could not be loaded.'), {
        title: 'Reports',
      }),
  );

  protected readonly stats = liveResource(
    () => this.api.stats(),
    this.reloads,
    (error) =>
      this.toast.error(apiErrorSummary(error, 'The summary could not be loaded.'), {
        title: 'Report summary',
      }),
  );

  protected readonly schedules = pagedResource(
    (request) => this.api.schedules(request),
    this.reloads,
    (error) =>
      this.toast.error(apiErrorSummary(error, 'The schedules could not be loaded.'), {
        title: 'Scheduled reports',
      }),
  );

  protected readonly reports = computed(() => this.catalog.value() ?? []);
  protected readonly reportTitles = computed(() => this.reports().map((report) => report.title));
  protected readonly refreshing = computed(
    () => this.catalog.loading() || this.stats.loading() || this.schedules.loading(),
  );

  protected readonly scheduleColumns = SCHEDULE_COLUMNS;
  protected readonly scheduleStatuses = SCHEDULE_STATUSES;
  protected readonly scheduleTones = SCHEDULE_TONES;

  /** The report and format being built right now ("id:CSV"), so only that button waits. */
  protected readonly downloading = signal<string | null>(null);

  protected readonly creating = signal(false);
  /** The schedule open in the edit form, if any. */
  protected readonly editing = signal<ScheduledReport | null>(null);
  protected readonly dialogOpen = computed(() => this.creating() || this.editing() !== null);
  /** True while a create or update request is in flight. */
  protected readonly saving = signal(false);

  /** The schedule waiting for a delete confirmation, if any. */
  protected readonly deleting = signal<ScheduledReport | null>(null);
  protected readonly deleteMessage = computed(() => {
    const entry = this.deleting();
    return entry
      ? `The ${entry.frequency.toLowerCase()} “${entry.name}” report will stop being sent to ${entry.recipients}. This can't be undone.`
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

  protected lastGenerated(report: Report): string {
    return report.lastGeneratedAt ? timeAgo(report.lastGeneratedAt) : 'Never';
  }

  protected isDownloading(report: Report, format: ReportFormat): boolean {
    return this.downloading() === `${report.id}:${format}`;
  }

  protected download(report: Report, format: ReportFormat): void {
    if (this.downloading() !== null) {
      return;
    }
    this.downloading.set(`${report.id}:${format}`);
    this.api
      .download(report, format)
      .pipe(finalize(() => this.downloading.set(null)))
      .subscribe({
        next: ({ filename, blob }) => {
          saveBlob(filename, blob);
          this.toast.success(`Saved as ${format}.`, { title: `${report.title} exported` });
          // The run is recorded on the server: "last generated" and the cards have moved.
          this.reload();
        },
        error: (error: unknown) => {
          const message = apiErrorSummary(error, `The ${format} file could not be built.`);
          if (apiErrorCode(error) === 'NOT_IMPLEMENTED') {
            // Not a failure: that format simply is not offered yet.
            this.toast.info(message, { title: report.title });
            return;
          }
          this.toast.error(message, { title: 'Export failed' });
        },
      });
  }

  protected saveSchedule(draft: ScheduleDraft): void {
    const original = this.editing();

    if (original) {
      const changes = changesTo(original, draft);
      if (Object.keys(changes).length === 0) {
        // Nothing was changed, so there is nothing to send.
        this.closeDialog();
        return;
      }
      this.send(this.api.updateSchedule(original.id, changes), true);
    } else {
      this.send(this.api.createSchedule(draft), false);
    }
  }

  private send(request: ReturnType<ReportsApi['createSchedule']>, isEdit: boolean): void {
    this.saving.set(true);
    request.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: (entry) => {
        this.toast.success(
          isEdit
            ? `${entry.name} will run ${entry.frequency.toLowerCase()}.`
            : `${entry.name} is scheduled ${entry.frequency.toLowerCase()}.`,
          { title: isEdit ? 'Schedule updated' : 'Report scheduled' },
        );
        this.closeDialog();
        if (!isEdit) {
          // Clear any search or filter that would hide the new schedule.
          this.table()?.reset();
        }
        this.reload();
      },
      // The form stays open with what was typed, so the problem can be fixed and resent.
      error: (error: unknown) =>
        this.toast.error(apiErrorSummary(error), {
          title: isEdit ? 'Could not update the schedule' : 'Could not schedule the report',
        }),
    });
  }

  protected confirmDelete(): void {
    const entry = this.deleting();
    if (!entry) {
      return;
    }
    this.api.removeSchedule(entry.id).subscribe({
      next: () => {
        this.toast.success(`${entry.name} is no longer scheduled.`, { title: 'Schedule deleted' });
        this.deleting.set(null);
        this.reload();
      },
      error: (error: unknown) => {
        this.toast.error(apiErrorSummary(error), { title: 'Could not delete the schedule' });
        this.deleting.set(null);
      },
    });
  }

  protected closeDialog(): void {
    this.creating.set(false);
    this.editing.set(null);
  }
}
