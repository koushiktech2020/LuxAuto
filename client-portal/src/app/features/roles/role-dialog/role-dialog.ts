import {
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Access, ModuleDef, ModuleKey, Role, RoleDraft } from '@app/features/roles/roles.data';
import { Icon } from '@app/shared/icons/icon';
import { BadgeTone } from '@app/shared/ui/badge/badge';
import { Combobox, toOptions } from '@app/shared/ui/combobox/combobox';
import { Segmented, SegmentedOption } from '@app/shared/ui/segmented/segmented';

/** Badge colours offered for a role, by the name shown in the form. */
const TONES: Record<string, BadgeTone> = {
  Gold: 'accent',
  Blue: 'info',
  Green: 'success',
  Orange: 'warning',
  Red: 'danger',
  Grey: 'neutral',
};
const DEFAULT_TONE = 'Blue';

const ACCESS_OPTIONS: readonly SegmentedOption<Access>[] = [
  { value: 'full', label: 'Full' },
  { value: 'view', label: 'View' },
  { value: 'none', label: 'None' },
];

/** Text that is only spaces counts as empty (the server trims it and would refuse it). */
const filledIn = (control: AbstractControl): ValidationErrors | null =>
  String(control.value ?? '').trim() === '' ? { required: true } : null;

/**
 * Modal form for creating a role, or editing one when `role` is set. Built on the native
 * <dialog> like <app-confirm-dialog>: the parent owns `open` and reacts to `save` / `cancel`.
 */
@Component({
  selector: 'app-role-dialog',
  imports: [ReactiveFormsModule, Icon, Combobox, Segmented],
  templateUrl: './role-dialog.html',
  styleUrl: './role-dialog.scss',
})
export class RoleDialog {
  readonly open = input.required<boolean>();
  /** The areas a role can be given access to, in matrix order. */
  readonly modules = input<readonly ModuleDef[]>([]);
  /** The role being edited; null means a new role. */
  readonly role = input<Role | null>(null);
  /** Names other roles already use; a role cannot take one of them. */
  readonly takenNames = input<readonly string[]>([]);
  /** True while the request is in flight: the form stays open and the button is disabled. */
  readonly saving = input(false);

  protected readonly editing = computed(() => this.role() !== null);

  readonly save = output<RoleDraft>();
  readonly cancel = output<void>();

  private readonly fb = inject(NonNullableFormBuilder);
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly accessOptions = ACCESS_OPTIONS;
  protected readonly tones = toOptions(Object.keys(TONES));

  /** One access level per module, edited with the segmented controls. */
  protected readonly access = signal<Record<string, Access>>({});

  protected readonly form = this.fb.group({
    name: ['', [filledIn, Validators.maxLength(60), (c: AbstractControl) => this.unique(c)]],
    description: ['', [filledIn, Validators.maxLength(200)]],
    tone: [DEFAULT_TONE],
  });

  constructor() {
    // A refused name must show on the field straight away, not on the next keystroke.
    effect(() => {
      this.takenNames();
      const name = this.form.controls.name;
      name.updateValueAndValidity({ emitEvent: false });
      if (name.hasError('taken')) {
        name.markAsTouched();
      }
    });

    effect(() => {
      const dialog = this.dialog()?.nativeElement;
      if (!dialog) {
        return;
      }
      const open = this.open();
      if (open && !dialog.open) {
        this.fill(this.role());
        this.show(dialog);
      } else if (!open && dialog.open) {
        this.hide(dialog);
      }
    });
  }

  private fill(role: Role | null): void {
    this.form.reset();
    this.access.set(
      Object.fromEntries(this.modules().map((module) => [module.key, role?.access[module.key] ?? 'none'])),
    );
    if (role) {
      const tone = Object.keys(TONES).find((name) => TONES[name] === role.tone) ?? DEFAULT_TONE;
      this.form.patchValue({ name: role.name, description: role.description, tone });
    }
  }

  private unique(control: AbstractControl): ValidationErrors | null {
    const name = String(control.value ?? '')
      .trim()
      .toLowerCase();
    return this.takenNames().some((taken) => taken.toLowerCase() === name) ? { taken: true } : null;
  }

  /** Shown as a red field once the user has visited it (or tried to submit). */
  protected invalid(name: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[name];
    return control.touched && control.invalid;
  }

  protected setAccess(key: ModuleKey, value: Access): void {
    this.access.update((levels) => ({ ...levels, [key]: value }));
  }

  protected setAll(value: Access): void {
    this.access.set(Object.fromEntries(this.modules().map((module) => [module.key, value])));
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { name, description, tone } = this.form.getRawValue();
    this.save.emit({
      name: name.trim(),
      description: description.trim(),
      tone: TONES[tone] ?? 'info',
      access: this.access() as RoleDraft['access'],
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
