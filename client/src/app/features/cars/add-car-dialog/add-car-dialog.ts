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
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  CAR_STATUSES,
  COMMON_BRANDS,
  Car,
  CarDraft,
  CarStatus,
} from '@app/features/cars/cars.data';
import { Icon } from '@app/shared/icons/icon';
import { ComboOption, Combobox, toOptions } from '@app/shared/ui/combobox/combobox';

const MIN_YEAR = 1990;

/**
 * Modal form for listing a new car, or editing one when `car` is set. Built on the native <dialog> like <app-confirm-dialog>:
 * the parent owns `open` and reacts to `save` / `cancel`.
 */
@Component({
  selector: 'app-add-car-dialog',
  imports: [ReactiveFormsModule, Icon, Combobox],
  templateUrl: './add-car-dialog.html',
  styleUrl: './add-car-dialog.scss',
})
export class AddCarDialog {
  readonly open = input.required<boolean>();
  /** The car being edited; null means a new listing. */
  readonly car = input<Car | null>(null);
  /** Brands already in the inventory; offered as suggestions next to the common ones. */
  readonly knownBrands = input<readonly string[]>([]);
  /** True while the request is in flight: the form stays open and the button is disabled. */
  readonly saving = input(false);

  protected readonly editing = computed(() => this.car() !== null);

  readonly save = output<CarDraft>();
  readonly cancel = output<void>();

  private readonly fb = inject(NonNullableFormBuilder);
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly maxYear = new Date().getFullYear() + 1;
  protected readonly minYear = MIN_YEAR;
  protected readonly statuses = toOptions(CAR_STATUSES);
  protected readonly brandOptions = computed<readonly ComboOption[]>(() =>
    [...new Set([...COMMON_BRANDS, ...this.knownBrands()])]
      .sort((a, b) => a.localeCompare(b))
      .map((brand) => ({ value: brand })),
  );

  protected readonly form = this.fb.group({
    brand: ['', Validators.required],
    name: ['', Validators.required],
    year: [
      this.maxYear - 1,
      [Validators.required, Validators.min(MIN_YEAR), Validators.max(this.maxYear)],
    ],
    price: this.fb.control<number | null>(null, [Validators.required, Validators.min(1)]),
    mileage: [0, [Validators.required, Validators.min(0)]],
    status: ['Available' as CarStatus],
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
        const car = this.car();
        if (car) {
          this.form.patchValue({ ...car });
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
    const { brand, name, year, price, mileage, status } = this.form.getRawValue();
    this.save.emit({
      brand: brand.trim(),
      name: name.trim(),
      year,
      price: price ?? 0,
      mileage,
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
