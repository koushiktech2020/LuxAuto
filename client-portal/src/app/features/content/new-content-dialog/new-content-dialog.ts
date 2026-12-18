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
} from '@angular/forms';
import { AuthService } from '@app/core/auth/auth.service';
import {
  CONTENT_STATUSES,
  CONTENT_TYPES,
  ContentDraft,
  ContentItem,
  ContentStatus,
  ContentType,
} from '@app/features/content/content.data';
import { Icon } from '@app/shared/icons/icon';
import { ComboOption, Combobox, toOptions } from '@app/shared/ui/combobox/combobox';

/** Required, and spaces alone do not count: the server trims text and would refuse it. */
const filledIn = (control: AbstractControl): ValidationErrors | null =>
  String(control.value ?? '').trim() === '' ? { required: true } : null;

/** Used when nobody is signed in (which the page does not allow); only a safety net. */
const FALLBACK_AUTHOR = 'Admin Panel';

/**
 * Modal form for creating a piece of content, or editing one when `item` is set. Built on the native <dialog> like
 * <app-confirm-dialog>: the parent owns `open` and reacts to `save` / `cancel`.
 */
@Component({
  selector: 'app-new-content-dialog',
  imports: [ReactiveFormsModule, Icon, Combobox],
  templateUrl: './new-content-dialog.html',
  styleUrl: './new-content-dialog.scss',
})
export class NewContentDialog {
  readonly open = input.required<boolean>();
  /** The content being edited; null means a new piece. */
  readonly item = input<ContentItem | null>(null);
  /** Authors already in the library, offered as suggestions next to the signed-in person. */
  readonly knownAuthors = input<readonly string[]>([]);
  /** True while the request is in flight: the form stays open and the button is disabled. */
  readonly saving = input(false);

  protected readonly editing = computed(() => this.item() !== null);

  readonly save = output<ContentDraft>();
  readonly cancel = output<void>();

  private readonly fb = inject(NonNullableFormBuilder);
  private readonly auth = inject(AuthService);
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly types = toOptions(CONTENT_TYPES);
  protected readonly statuses = toOptions(CONTENT_STATUSES);
  /** The signed-in person is the default author of what they write. */
  private readonly me = computed(() => this.auth.admin()?.fullName ?? FALLBACK_AUTHOR);

  protected readonly authors = computed<readonly ComboOption[]>(() =>
    toOptions([...new Set([this.me(), ...this.knownAuthors()])]),
  );

  protected readonly form = this.fb.group({
    title: ['', filledIn],
    type: ['Blog post' as ContentType],
    author: [FALLBACK_AUTHOR, filledIn],
    status: ['Draft' as ContentStatus],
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
        const item = this.item();
        if (item) {
          this.form.patchValue({ ...item });
        } else {
          this.form.patchValue({ author: this.me() });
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
    const { title, type, author, status } = this.form.getRawValue();
    this.save.emit({
      title: title.trim(),
      type,
      author: author.trim(),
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
