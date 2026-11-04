import { TestBed } from '@angular/core/testing';
import { Ticket, TicketDraft } from '@app/features/support/support.data';
import { TicketDialog } from '@app/features/support/ticket-dialog/ticket-dialog';

interface Control {
  value: unknown;
}
interface DialogInternals {
  form: { controls: Record<string, Control>; patchValue(value: object): void };
  submit(): void;
  requesterOptions(): { value: string; hint?: string }[];
}

function create(inputs: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(TicketDialog);
  fixture.componentRef.setInput('open', true);
  for (const [name, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(name, value);
  }
  fixture.detectChanges();
  const saved: TicketDraft[] = [];
  fixture.componentInstance.save.subscribe((draft) => saved.push(draft));
  return { fixture, dialog: fixture.componentInstance as unknown as DialogInternals, saved };
}

const ticket: Ticket = {
  id: 't1',
  number: '#T-1042',
  subject: 'Payment stuck',
  requester: 'Sara Khan',
  description: 'Charged twice.',
  priority: 'High',
  status: 'Resolved',
  createdAt: '',
  updatedAt: '',
};

describe('TicketDialog', () => {
  it('starts a new ticket as Medium priority and Open', () => {
    const { dialog } = create();

    expect(dialog.form.controls['priority']?.value).toBe('Medium');
    expect(dialog.form.controls['status']?.value).toBe('Open');
  });

  it('suggests the customers it is given, with their role', () => {
    const { dialog } = create({ requesters: [{ name: 'Sara Khan', role: 'Buyer' }] });

    expect(dialog.requesterOptions()).toEqual([{ value: 'Sara Khan', hint: 'Buyer' }]);
  });

  it('trims what was typed before handing it over', () => {
    const { dialog, saved } = create();
    dialog.form.patchValue({
      subject: '  Cannot upload photos ',
      requester: ' Anyone Not Listed ',
      description: '  details ',
    });
    dialog.submit();

    expect(saved).toEqual([
      {
        subject: 'Cannot upload photos',
        requester: 'Anyone Not Listed',
        description: 'details',
        priority: 'Medium',
        status: 'Open',
      },
    ]);
  });

  it('refuses a blank subject or requester', () => {
    const { dialog, saved } = create();
    dialog.form.patchValue({ subject: '   ', requester: '' });
    dialog.submit();

    expect(saved).toEqual([]);
  });

  it('shows an edited ticket as it is now', () => {
    const { dialog } = create({ ticket });

    expect(dialog.form.controls['subject']?.value).toBe('Payment stuck');
    expect(dialog.form.controls['description']?.value).toBe('Charged twice.');
    expect(dialog.form.controls['status']?.value).toBe('Resolved');
  });

  it('disables the button while saving', () => {
    const { fixture } = create({ saving: true });
    const button = fixture.nativeElement.querySelector('button[type=submit]') as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.textContent).toContain('Saving');
  });
});
