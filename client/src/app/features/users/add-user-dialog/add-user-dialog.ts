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
  AppUser,
  USER_ROLES,
  USER_STATUSES,
  UserDraft,
  UserRole,
  UserStatus,
} from '@app/features/users/users.data';
import { Icon } from '@app/shared/icons/icon';
import { Combobox, toOptions } from '@app/shared/ui/combobox/combobox';

/**
 * Modal form for adding a user, or editing one when `user` is set. Built on the native <dialog> like <app-confirm-dialog>:
 * the parent owns `open` and reacts to `save` / `cancel`.
 */
@Component({
  selector: 'app-add-user-dialog',
  imports: [ReactiveFormsModule, Icon, Combobox],
  templateUrl: './add-user-dialog.html',
  styleUrl: './add-user-dialog.scss',
})
export class AddUserDialog {
  readonly open = input.required<boolean>();
  /**
   * Emails the server has refused as already registered. The server owns that check (it is the
   * only one that sees every account); the form just shows the problem on the field.
   */
  readonly takenEmails = input<readonly string[]>([]);
  /** The user being edited; null means a new account. */
  readonly user = input<AppUser | null>(null);
  /** True while the request is in flight: the form stays open and the button is disabled. */
  readonly saving = input(false);

  protected readonly editing = computed(() => this.user() !== null);

  readonly save = output<UserDraft>();
  readonly cancel = output<void>();

  private readonly fb = inject(NonNullableFormBuilder);
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly roles = toOptions(USER_ROLES);
  protected readonly statuses = toOptions(USER_STATUSES);

  protected readonly form = this.fb.group({
    name: ['', Validators.required],
    email: [
      '',
      [
        Validators.required,
        (c: AbstractControl) => this.wellFormed(c),
        (c: AbstractControl) => this.unique(c),
      ],
    ],
    role: ['Buyer' as UserRole],
    status: ['Active' as UserStatus],
  });

  constructor() {
    // A refused email must show on the field straight away, not on the next keystroke.
    effect(() => {
      this.takenEmails();
      const email = this.form.controls.email;
      email.updateValueAndValidity({ emitEvent: false });
      if (email.hasError('taken')) {
        email.markAsTouched();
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
        const user = this.user();
        if (user) {
          this.form.patchValue({ ...user });
        }
        this.show(dialog);
      } else if (!open && dialog.open) {
        this.hide(dialog);
      }
    });
  }

  /** A pasted address often has a space at either end; that is not what makes it wrong. */
  private wellFormed(control: AbstractControl): ValidationErrors | null {
    const trimmed = String(control.value ?? '').trim();
    return trimmed === '' ? null : Validators.email({ value: trimmed } as AbstractControl);
  }

  private unique(control: AbstractControl): ValidationErrors | null {
    const email = String(control.value ?? '')
      .trim()
      .toLowerCase();
    return this.takenEmails().some((taken) => taken.toLowerCase() === email)
      ? { taken: true }
      : null;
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
    const { name, email, role, status } = this.form.getRawValue();
    this.save.emit({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      role,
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
