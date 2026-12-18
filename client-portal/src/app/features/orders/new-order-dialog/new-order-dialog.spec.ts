import { TestBed } from '@angular/core/testing';
import { CarChoice, CustomerChoice, Order, OrderDraft } from '@app/features/orders/orders.data';
import { NewOrderDialog } from '@app/features/orders/new-order-dialog/new-order-dialog';

const CUSTOMERS: CustomerChoice[] = [
  { id: 'u1', name: 'Arjun Mehta', email: 'arjun@mail.example', role: 'Buyer' },
  { id: 'u2', name: 'Sara Khan', email: 'sara@mail.example', role: 'Buyer' },
];
const CARS: CarChoice[] = [
  { id: 'c1', label: 'Rolls-Royce Ghost', price: 389000 },
  { id: 'c2', label: 'Ferrari 296 GTB', price: 322000 },
];

interface DialogInternals {
  form: {
    controls: Record<
      string,
      {
        value: unknown;
        valid: boolean;
        hasError(code: string): boolean;
        markAsTouched(): void;
        dirty: boolean;
      }
    >;
    patchValue(value: object): void;
    reset(): void;
    valid: boolean;
  };
  submit(): void;
  customerOptions(): { value: string; hint?: string }[];
  carOptions(): { value: string; hint?: string }[];
  unknown(name: 'customer' | 'car'): boolean;
}

function create(inputs: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(NewOrderDialog);
  fixture.componentRef.setInput('open', true);
  fixture.componentRef.setInput('customers', CUSTOMERS);
  fixture.componentRef.setInput('cars', CARS);
  for (const [name, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(name, value);
  }
  fixture.detectChanges();
  const dialog = fixture.componentInstance as unknown as DialogInternals;
  const saved: OrderDraft[] = [];
  fixture.componentInstance.save.subscribe((draft) => saved.push(draft));
  return { fixture, dialog, saved };
}

describe('NewOrderDialog', () => {
  it('offers the customers and cars it was given, with a helpful hint beside each', () => {
    const { dialog } = create();

    expect(dialog.customerOptions()).toEqual([
      { value: 'Arjun Mehta', hint: 'arjun@mail.example' },
      { value: 'Sara Khan', hint: 'sara@mail.example' },
    ]);
    expect(dialog.carOptions()).toEqual([
      { value: 'Rolls-Royce Ghost', hint: '$389,000' },
      { value: 'Ferrari 296 GTB', hint: '$322,000' },
    ]);
  });

  it('turns the chosen names into ids, and sends exactly the draft', () => {
    const { dialog, saved } = create();
    dialog.form.patchValue({
      customer: ' sara khan ', // case and spaces do not matter
      car: 'Ferrari 296 GTB',
      payment: 'Lease',
      status: 'Processing',
      channel: 'Website',
    });
    dialog.submit();

    expect(saved).toEqual([
      {
        customerId: 'u2',
        carId: 'c2',
        amount: 322000, // filled in from the car
        payment: 'Lease',
        status: 'Processing',
        channel: 'Website',
      },
    ]);
  });

  it('fills in the car’s price, unless an amount was typed by hand', () => {
    const { dialog } = create();
    dialog.form.patchValue({ car: 'Rolls-Royce Ghost' });
    expect(dialog.form.controls['amount']?.value).toBe(389000);

    const hand = create();
    const amount = hand.dialog.form.controls['amount'] as unknown as {
      setValue(v: number): void;
      markAsDirty(): void;
    };
    amount.setValue(300000);
    amount.markAsDirty();
    hand.dialog.form.patchValue({ car: 'Rolls-Royce Ghost' });
    expect(hand.dialog.form.controls['amount']?.value).toBe(300000);
  });

  it('refuses a customer or car that is not on the list, since the server needs a real record', () => {
    const { dialog, saved } = create();
    dialog.form.patchValue({ customer: 'Someone New', car: 'Ferrari 296 GTB', amount: 1 });
    dialog.form.controls['customer']?.markAsTouched();
    dialog.submit();

    expect(saved).toEqual([]);
    expect(dialog.form.controls['customer']?.hasError('unknown')).toBe(true);
    expect(dialog.unknown('customer')).toBe(true);
    expect(dialog.unknown('car')).toBe(false);
  });

  it('re-checks what was typed when the lists arrive after the form opened', () => {
    const { fixture, dialog } = create({ customers: [], cars: [] });
    dialog.form.patchValue({ customer: 'Arjun Mehta', car: 'Rolls-Royce Ghost' });
    expect(dialog.form.controls['customer']?.hasError('unknown')).toBe(true);

    fixture.componentRef.setInput('customers', CUSTOMERS);
    fixture.componentRef.setInput('cars', CARS);
    fixture.detectChanges();

    expect(dialog.form.controls['customer']?.hasError('unknown')).toBe(false);
    expect(dialog.form.controls['car']?.hasError('unknown')).toBe(false);
  });

  it('keeps an edited order’s own car selectable even after the car is no longer offered', () => {
    const order = {
      id: 'o1',
      number: '#ORD-2000',
      customerId: 'u1',
      customerName: 'Arjun Mehta',
      carId: 'sold-car',
      carLabel: 'Ferrari Roma Spider',
      carBrand: 'Ferrari',
      amount: 258000,
      payment: 'Finance',
      status: 'Delivered',
      channel: 'Referrals',
    } as Order;
    const { dialog, saved } = create({ order });

    // The sold car is not in CARS, yet the order can still be saved with a new status.
    expect(dialog.form.controls['car']?.value).toBe('Ferrari Roma Spider');
    expect(dialog.form.valid).toBe(true);
    dialog.form.patchValue({ status: 'Cancelled' });
    dialog.submit();

    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
      carId: 'sold-car',
      customerId: 'u1',
      status: 'Cancelled',
      channel: 'Referrals',
    });
  });

  it('disables the button while saving', () => {
    const { fixture } = create({ saving: true });
    const button = fixture.nativeElement.querySelector('button[type=submit]') as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.textContent).toContain('Saving');
  });
});
