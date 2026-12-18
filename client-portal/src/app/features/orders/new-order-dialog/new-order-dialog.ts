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
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import {
  CarChoice,
  CustomerChoice,
  ORDER_CHANNELS,
  ORDER_PAYMENTS,
  ORDER_STATUSES,
  Order,
  OrderChannel,
  OrderDraft,
  OrderPayment,
  OrderStatus,
} from '@app/features/orders/orders.data';
import { Icon } from '@app/shared/icons/icon';
import { ComboOption, Combobox, toOptions } from '@app/shared/ui/combobox/combobox';

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Modal form for booking a new order, or editing one when `order` is set. Built on the native <dialog> like <app-confirm-dialog>:
 * the parent owns `open`, supplies the customers and cars to pick from, and reacts to `save` / `cancel`.
 * The order number is assigned by the server, so the form never asks for one.
 */
@Component({
  selector: 'app-new-order-dialog',
  imports: [ReactiveFormsModule, Icon, Combobox],
  templateUrl: './new-order-dialog.html',
  styleUrl: './new-order-dialog.scss',
})
export class NewOrderDialog {
  readonly open = input.required<boolean>();
  /** The order being edited; null means a new booking. */
  readonly order = input<Order | null>(null);
  /** Everyone who can be picked as the customer. */
  readonly customers = input<readonly CustomerChoice[]>([]);
  /** The cars that can be put on an order. */
  readonly cars = input<readonly CarChoice[]>([]);
  /** True while the request is in flight: the form stays open and the button is disabled. */
  readonly saving = input(false);

  protected readonly editing = computed(() => this.order() !== null);

  readonly save = output<OrderDraft>();
  readonly cancel = output<void>();

  private readonly fb = inject(NonNullableFormBuilder);
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly payments = toOptions(ORDER_PAYMENTS);
  protected readonly statuses = toOptions(ORDER_STATUSES);
  protected readonly channels = toOptions(ORDER_CHANNELS);

  /**
   * What can be picked. An order being edited always keeps its own customer and car in the list,
   * even if that car has since been sold and would no longer be offered for a new order.
   */
  private readonly customerChoices = computed<readonly CustomerChoice[]>(() => {
    const list = this.customers();
    const order = this.order();
    return order && !list.some((c) => c.id === order.customerId)
      ? [...list, { id: order.customerId, name: order.customerName, email: '', role: '' }]
      : list;
  });
  private readonly carChoices = computed<readonly CarChoice[]>(() => {
    const list = this.cars();
    const order = this.order();
    return order && !list.some((c) => c.id === order.carId)
      ? [...list, { id: order.carId, label: order.carLabel, price: order.amount }]
      : list;
  });

  protected readonly customerOptions = computed<readonly ComboOption[]>(() =>
    this.customerChoices().map((c) => ({ value: c.name, hint: c.email || c.role })),
  );
  protected readonly carOptions = computed<readonly ComboOption[]>(() =>
    this.carChoices().map((c) => ({ value: c.label, hint: `$${c.price.toLocaleString('en-US')}` })),
  );

  /** The typed text must be one of the people or cars on offer: the server needs a real record. */
  private readonly isKnown =
    (names: () => readonly string[]) =>
    (control: AbstractControl<string>): ValidationErrors | null => {
      const text = control.value.trim();
      return text === '' || names().some((name) => same(name, text)) ? null : { unknown: true };
    };

  protected readonly form = this.fb.group({
    customer: [
      '',
      [Validators.required, this.isKnown(() => this.customerChoices().map((c) => c.name))],
    ],
    car: ['', [Validators.required, this.isKnown(() => this.carChoices().map((c) => c.label))]],
    amount: this.fb.control<number | null>(null, [Validators.required, Validators.min(1)]),
    payment: ['Full payment' as OrderPayment],
    status: ['Pending' as OrderStatus],
    channel: ['Showroom' as OrderChannel],
  });

  constructor() {
    // Picking a listed car fills in its asking price, unless the amount was typed by hand.
    this.form.controls.car.valueChanges
      .pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe((label) => {
        const match = this.carChoices().find((car) => same(car.label, label));
        const amount = this.form.controls.amount;
        if (match && !amount.dirty) {
          amount.setValue(match.price);
        }
      });

    // The lists arrive after the form opens; check what was typed again against them.
    effect(() => {
      this.customerChoices();
      this.carChoices();
      this.form.controls.customer.updateValueAndValidity({ emitEvent: false });
      this.form.controls.car.updateValueAndValidity({ emitEvent: false });
    });

    effect(() => {
      const dialog = this.dialog()?.nativeElement;
      if (!dialog) {
        return;
      }
      const open = this.open();
      if (open && !dialog.open) {
        this.form.reset();
        const order = this.order();
        if (order) {
          // The car first: choosing it would otherwise overwrite the amount with its list price.
          this.form.patchValue({ customer: order.customerName, car: order.carLabel });
          this.form.patchValue({
            amount: order.amount,
            payment: order.payment,
            status: order.status,
            channel: order.channel,
          });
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

  /** True when the text is something, but not a customer or car we have. */
  protected unknown(name: 'customer' | 'car'): boolean {
    const control = this.form.controls[name];
    return control.touched && control.hasError('unknown');
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { customer, car, amount, payment, status, channel } = this.form.getRawValue();
    const customerChoice = this.customerChoices().find((c) => same(c.name, customer));
    const carChoice = this.carChoices().find((c) => same(c.label, car));
    if (!customerChoice || !carChoice) {
      this.form.markAllAsTouched();
      return;
    }
    this.save.emit({
      customerId: customerChoice.id,
      carId: carChoice.id,
      amount: amount ?? 0,
      payment,
      status,
      channel,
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
