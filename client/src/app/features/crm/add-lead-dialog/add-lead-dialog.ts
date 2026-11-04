import {
  Component,
  DestroyRef,
  computed,
  ElementRef,
  effect,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { CarSuggestion, LeadDraft, NewLead } from '@app/features/crm/crm.data';
import { Icon } from '@app/shared/icons/icon';
import { ComboOption, Combobox, toOptions } from '@app/shared/ui/combobox/combobox';
import { toDateInput } from '@app/shared/utils/date';

/** A column the lead can be put in. */
export interface StageChoice {
  id: string;
  name: string;
}

/**
 * Modal form for adding a lead to the pipeline, or editing one when `entry` is set. Built on the native <dialog> like
 * <app-confirm-dialog>: the parent owns `open`, supplies the columns and car suggestions, and reacts to `save` / `cancel`.
 */
@Component({
  selector: 'app-add-lead-dialog',
  imports: [ReactiveFormsModule, Icon, Combobox],
  templateUrl: './add-lead-dialog.html',
  styleUrl: './add-lead-dialog.scss',
})
export class AddLeadDialog {
  readonly open = input.required<boolean>();
  /** The lead being edited, with its column; null means a new lead. */
  readonly entry = input<NewLead | null>(null);
  /** The pipeline's columns, left to right. A new lead starts in the first one. */
  readonly stages = input<readonly StageChoice[]>([]);
  /** Cars to suggest in "Interested in"; picking one fills in the deal value. */
  readonly cars = input<readonly CarSuggestion[]>([]);
  /** True while the request is in flight: the form stays open and the button is disabled. */
  readonly saving = input(false);

  protected readonly editing = computed(() => this.entry() !== null);

  readonly save = output<LeadDraft>();
  readonly cancel = output<void>();

  private readonly fb = inject(NonNullableFormBuilder);
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly stageOptions = computed(() => toOptions(this.stages().map((s) => s.name)));
  protected readonly carOptions = computed<readonly ComboOption[]>(() =>
    this.cars().map((car) => ({
      value: car.label,
      hint: `$${car.price.toLocaleString('en-US')}`,
    })),
  );

  protected readonly form = this.fb.group({
    name: ['', Validators.required],
    car: ['', Validators.required],
    value: this.fb.control<number | null>(null, [Validators.required, Validators.min(1)]),
    stage: [''],
    note: [''],
    /** "YYYY-MM-DD" from the date box, or empty for no follow-up. */
    followUp: [''],
  });

  constructor() {
    // Picking a listed car fills in its asking price, unless the value was typed by hand.
    this.form.controls.car.valueChanges
      .pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe((label) => {
        const match = this.cars().find(
          (car) => car.label.toLowerCase() === label.trim().toLowerCase(),
        );
        const value = this.form.controls.value;
        if (match && !value.dirty) {
          value.setValue(match.price);
        }
      });

    effect(() => {
      const dialog = this.dialog()?.nativeElement;
      if (!dialog) {
        return;
      }
      const open = this.open();
      if (open && !dialog.open) {
        this.form.reset();
        const entry = this.entry();
        if (entry) {
          const { lead, stage } = entry;
          // The car first: choosing it would otherwise overwrite the value with its list price.
          this.form.patchValue({
            name: lead.name,
            car: lead.car,
            stage,
            note: lead.note,
            followUp: lead.followUpAt ? toDateInput(new Date(lead.followUpAt)) : '',
          });
          this.form.patchValue({ value: lead.value });
        } else {
          this.form.patchValue({ stage: this.stages()[0]?.name ?? '' });
        }
        this.show(dialog);
      } else if (!open && dialog.open) {
        this.hide(dialog);
      }
    });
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
    const { name, car, value, stage, note, followUp } = this.form.getRawValue();
    const stageChoice = this.stages().find((choice) => choice.name === stage) ?? this.stages()[0];
    if (!stageChoice) {
      return; // no columns yet (still loading), so there is nowhere to put the lead
    }
    this.save.emit({
      name: name.trim(),
      car: car.trim(),
      value: value ?? 0,
      stageId: stageChoice.id,
      note: note.trim() || 'Added manually',
      // A date with no time means "from the start of that day": it is due all day.
      followUpAt: followUp ? new Date(`${followUp}T00:00:00`).toISOString() : null,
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
