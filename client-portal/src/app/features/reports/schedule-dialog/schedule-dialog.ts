import {
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import {
  SCHEDULE_FREQUENCIES,
  SCHEDULE_STATUSES,
  ScheduleDraft,
  ScheduleFrequency,
  ScheduleStatus,
  ScheduledReport,
} from '@app/features/reports/reports.data';
import { Icon } from '@app/shared/icons/icon';
import { Combobox, toOptions } from '@app/shared/ui/combobox/combobox';
import { toDateInput } from '@app/shared/utils/date';

const DEFAULT_TIME = '09:00';
const TEAMS = ['Management team', 'Sales team', 'Finance', 'Support leads', 'Operations'];

/** Text that is only spaces counts as empty (the server trims it and would refuse it). */
const filledIn = (control: AbstractControl): ValidationErrors | null =>
  String(control.value ?? '').trim() === '' ? { required: true } : null;

function tomorrow(): Date {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  return date;
}

/** "HH:mm" in local time, the way an <input type="time"> wants it. */
function toTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Modal form for scheduling a report, or editing a schedule when `entry` is set. Built on the
 * native <dialog> like <app-confirm-dialog>: the parent owns `open` and reacts to `save` /
 * `cancel`.
 */
@Component({
  selector: 'app-schedule-dialog',
  imports: [ReactiveFormsModule, Icon, Combobox],
  templateUrl: './schedule-dialog.html',
  styleUrl: './schedule-dialog.scss',
})
export class ScheduleDialog {
  readonly open = input.required<boolean>();
  /** The titles of the reports that can be scheduled. */
  readonly reports = input<readonly string[]>([]);
  /** The schedule being edited; null means a new one. */
  readonly entry = input<ScheduledReport | null>(null);
  /** True while the request is in flight: the form stays open and the button is disabled. */
  readonly saving = input(false);

  protected readonly editing = computed(() => this.entry() !== null);

  readonly save = output<ScheduleDraft>();
  readonly cancel = output<void>();

  private readonly fb = inject(NonNullableFormBuilder);
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');

  /** The reports to pick from, plus the edited schedule's own name if it is something else. */
  protected readonly reportOptions = computed(() => {
    const names = this.reports();
    const own = this.entry()?.name;
    return toOptions(own && !names.includes(own) ? [...names, own] : names);
  });
  protected readonly frequencies = toOptions(SCHEDULE_FREQUENCIES);
  protected readonly statuses = toOptions(SCHEDULE_STATUSES);
  protected readonly teams = toOptions(TEAMS);
  /** The earliest date a new schedule can start on. */
  protected readonly today = toDateInput(new Date());

  protected readonly form = this.fb.group({
    report: ['', filledIn],
    frequency: ['Weekly' as ScheduleFrequency],
    date: [toDateInput(tomorrow()), [Validators.required, (c: AbstractControl) => this.notPast(c)]],
    time: [DEFAULT_TIME, Validators.required],
    recipients: ['', [filledIn, Validators.maxLength(200)]],
    status: ['Active' as ScheduleStatus],
  });

  constructor() {
    effect(() => {
      const dialog = this.dialog()?.nativeElement;
      if (!dialog) {
        return;
      }
      const open = this.open();
      if (open && !dialog.open) {
        this.form.reset({ report: this.reports()[0] ?? '' });
        const entry = this.entry();
        if (entry) {
          const next = new Date(entry.nextRunAt);
          this.form.patchValue({
            report: entry.name,
            frequency: entry.frequency,
            recipients: entry.recipients,
            status: entry.status,
            ...(Number.isNaN(next.getTime())
              ? {}
              : { date: toDateInput(next), time: toTimeInput(next) }),
          });
        }
        this.show(dialog);
      } else if (!open && dialog.open) {
        this.hide(dialog);
      }
    });
  }

  /** A new schedule cannot start in the past; existing ones may keep their old date. */
  private notPast(control: AbstractControl): ValidationErrors | null {
    return !this.editing() && control.value && control.value < this.today ? { past: true } : null;
  }

  /** Shown as a red field once the user has visited it (or tried to submit). */
  protected invalid(name: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[name];
    return control.touched && control.invalid;
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { report, frequency, date, time, recipients, status } = this.form.getRawValue();
    this.save.emit({
      name: report.trim(),
      frequency,
      // The date and time are the user's local ones; the server keeps the exact moment.
      nextRunAt: new Date(`${date}T${time}`).toISOString(),
      recipients: recipients.trim(),
      status,
    });
  }

  // Test DOMs (jsdom) may lack showModal()/close(); fall back to the plain `open` attribute.
  private show(dialog: HTMLDialogElement): void {
    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  private hide(dialog: HTMLDialogElement): void {
    if (typeof dialog.close === 'function') {
      dialog.close();
    } else {
      dialog.removeAttribute('open');
    }
  }

  /** Click on the dimmed backdrop (the <dialog> element itself) counts as cancel. */
  protected onDialogClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.cancel.emit();
    }
  }

  /** Escape closes a native dialog by itself; keep our state in sync. */
  protected onNativeCancel(event: Event): void {
    event.preventDefault();
    this.cancel.emit();
  }
}
