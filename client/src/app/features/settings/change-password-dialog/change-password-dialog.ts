import { Component, ElementRef, effect, inject, input, output, viewChild } from '@angular/core';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Icon } from '@app/shared/icons/icon';

export interface PasswordChange {
  currentPassword: string;
  newPassword: string;
}

/** Mirrors the server's rule: 8 to 72 bytes, with letters and numbers. */
function strongEnough(control: AbstractControl): ValidationErrors | null {
  const value = String(control.value ?? '');
  if (value === '') {
    return null;
  }
  if (value.length < 8) {
    return { weak: 'Use at least 8 characters' };
  }
  if (new TextEncoder().encode(value).length > 72) {
    return { weak: 'Use at most 72 bytes' };
  }
  return /[A-Za-z]/.test(value) && /\d/.test(value) ? null : { weak: 'Use letters and numbers' };
}

/**
 * Modal form for changing the signed-in member's own password. Built on the native <dialog> like
 * the other dialogs: the parent owns `open` and reacts to `save` / `cancel`.
 */
@Component({
  selector: 'app-change-password-dialog',
  imports: [ReactiveFormsModule, Icon],
  templateUrl: './change-password-dialog.html',
  styleUrl: './change-password-dialog.scss',
})
export class ChangePasswordDialog {
  readonly open = input.required<boolean>();
  /** True while the request is in flight: the form stays open and the button is disabled. */
  readonly saving = input(false);
  /**
   * The "current password" the server refused. Only the server can tell, so the form just marks
   * the field until that text is changed.
   */
  readonly refusedCurrent = input<string | null>(null);

  readonly save = output<PasswordChange>();
  readonly cancel = output<void>();

  private readonly fb = inject(NonNullableFormBuilder);
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly form = this.fb.group({
    currentPassword: [
      '',
      [Validators.required, (c: AbstractControl) => this.notRefused(c)],
    ],
    newPassword: ['', [Validators.required, strongEnough]],
    confirmPassword: ['', Validators.required],
  });

  constructor() {
    // A refusal must show on the field straight away, not on the next keystroke.
    effect(() => {
      this.refusedCurrent();
      const current = this.form.controls.currentPassword;
      current.updateValueAndValidity({ emitEvent: false });
      if (current.hasError('refused')) {
        current.markAsTouched();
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
        this.show(dialog);
      } else if (!open && dialog.open) {
        this.hide(dialog);
      }
    });
  }

  private notRefused(control: AbstractControl): ValidationErrors | null {
    const refused = this.refusedCurrent();
    return refused !== null && control.value === refused ? { refused: true } : null;
  }

  protected invalid(name: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[name];
    return control.touched && control.invalid;
  }

  protected get weakReason(): string {
    const error = this.form.controls.newPassword.getError('weak') as string | null;
    return error ?? '';
  }

  protected get mismatch(): boolean {
    const { newPassword, confirmPassword } = this.form.controls;
    return confirmPassword.touched && confirmPassword.value !== newPassword.value;
  }

  protected get unchanged(): boolean {
    const { currentPassword, newPassword } = this.form.controls;
    return newPassword.value !== '' && newPassword.value === currentPassword.value;
  }

  protected submit(): void {
    this.form.markAllAsTouched();
    const { currentPassword, newPassword, confirmPassword } = this.form.getRawValue();
    if (this.form.invalid || newPassword !== confirmPassword || newPassword === currentPassword) {
      return;
    }
    this.save.emit({ currentPassword, newPassword });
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
