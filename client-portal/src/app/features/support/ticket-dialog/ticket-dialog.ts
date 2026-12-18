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
  RequesterChoice,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  Ticket,
  TicketDraft,
  TicketPriority,
  TicketStatus,
} from '@app/features/support/support.data';
import { Icon } from '@app/shared/icons/icon';
import { ComboOption, Combobox, toOptions } from '@app/shared/ui/combobox/combobox';

/** Text that is only spaces counts as empty (the server trims it and would refuse it). */
const filledIn = (control: AbstractControl): ValidationErrors | null =>
  String(control.value ?? '').trim() === '' ? { required: true } : null;

/**
 * Modal form for opening a ticket, or editing one when `ticket` is set. Built on the native
 * <dialog> like <app-confirm-dialog>: the parent owns `open` and reacts to `save` / `cancel`.
 */
@Component({
  selector: 'app-ticket-dialog',
  imports: [ReactiveFormsModule, Icon, Combobox],
  templateUrl: './ticket-dialog.html',
  styleUrl: './ticket-dialog.scss',
})
export class TicketDialog {
  readonly open = input.required<boolean>();
  /** The customers to suggest as the requester (anyone else can still be typed in). */
  readonly requesters = input<readonly RequesterChoice[]>([]);
  /** The ticket being edited; null means a new ticket. */
  readonly ticket = input<Ticket | null>(null);
  /** True while the request is in flight: the form stays open and the button is disabled. */
  readonly saving = input(false);

  protected readonly editing = computed(() => this.ticket() !== null);

  readonly save = output<TicketDraft>();
  readonly cancel = output<void>();

  private readonly fb = inject(NonNullableFormBuilder);
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly priorities = toOptions(TICKET_PRIORITIES);
  protected readonly statuses = toOptions(TICKET_STATUSES);
  protected readonly requesterOptions = computed<readonly ComboOption[]>(() =>
    this.requesters().map((user) => ({ value: user.name, hint: user.role })),
  );

  protected readonly form = this.fb.group({
    subject: ['', [filledIn, Validators.maxLength(160)]],
    requester: ['', [filledIn, Validators.maxLength(80)]],
    description: ['', Validators.maxLength(2000)],
    priority: ['Medium' as TicketPriority],
    status: ['Open' as TicketStatus],
  });

  constructor() {
    effect(() => {
      const dialog = this.dialog()?.nativeElement;
      if (!dialog) {
        return;
      }
      const open = this.open();
      if (open && !dialog.open) {
        this.form.reset();
        const ticket = this.ticket();
        if (ticket) {
          this.form.patchValue({ ...ticket, description: ticket.description ?? '' });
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
    const { subject, requester, description, priority, status } = this.form.getRawValue();
    this.save.emit({
      subject: subject.trim(),
      requester: requester.trim(),
      description: description.trim(),
      priority,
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
