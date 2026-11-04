import { TestBed } from '@angular/core/testing';
import { AppUser, UserDraft } from '@app/features/users/users.data';
import { AddUserDialog } from '@app/features/users/add-user-dialog/add-user-dialog';

interface DialogInternals {
  form: {
    controls: Record<string, { hasError(code: string): boolean; touched: boolean; value: unknown }>;
    patchValue(value: object): void;
    valid: boolean;
  };
  submit(): void;
}

function create(inputs: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(AddUserDialog);
  fixture.componentRef.setInput('open', true);
  for (const [name, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(name, value);
  }
  fixture.detectChanges();
  const saved: UserDraft[] = [];
  fixture.componentInstance.save.subscribe((draft) => saved.push(draft));
  return { fixture, dialog: fixture.componentInstance as unknown as DialogInternals, saved };
}

describe('AddUserDialog', () => {
  it('sends a clean draft: trimmed name, lower-case email, and nothing the server decides', () => {
    const { dialog, saved } = create();
    dialog.form.patchValue({
      name: '  Aarav Shah ',
      email: ' Aarav@Mail.Example ',
      role: 'Dealer',
      status: 'Pending',
    });
    dialog.submit();

    expect(saved).toEqual([
      { name: 'Aarav Shah', email: 'aarav@mail.example', role: 'Dealer', status: 'Pending' },
    ]);
  });

  it('refuses a missing name or a malformed email without sending anything', () => {
    const { dialog, saved } = create();
    dialog.form.patchValue({ name: '', email: 'not-an-email' });
    dialog.submit();
    expect(saved).toEqual([]);
  });

  it('marks the email field when the server says the address is taken, at once and whatever the case', () => {
    const { fixture, dialog, saved } = create();
    dialog.form.patchValue({ name: 'Aarav', email: 'Aarav@Mail.Example' });
    expect(dialog.form.controls['email']?.hasError('taken')).toBe(false);

    // The server refused the address after the form was sent.
    fixture.componentRef.setInput('takenEmails', ['aarav@mail.example']);
    fixture.detectChanges();

    expect(dialog.form.controls['email']?.hasError('taken')).toBe(true);
    expect(dialog.form.controls['email']?.touched).toBe(true);
    expect(fixture.nativeElement.querySelector('.note-inline')?.textContent).toContain(
      'already registered',
    );

    dialog.submit(); // cannot be sent again as it is
    expect(saved).toEqual([]);

    // Typing a different address clears the problem.
    dialog.form.patchValue({ email: 'aarav.shah@mail.example' });
    expect(dialog.form.controls['email']?.hasError('taken')).toBe(false);
  });

  it('fills the form from the user being edited', () => {
    const user = {
      id: 'u1',
      name: 'Sara Khan',
      email: 'sara@mail.example',
      role: 'Seller',
      status: 'Suspended',
    } as AppUser;
    const { dialog } = create({ user });

    expect(dialog.form.controls['name']?.value).toBe('Sara Khan');
    expect(dialog.form.controls['role']?.value).toBe('Seller');
    expect(dialog.form.controls['status']?.value).toBe('Suspended');
  });

  it('disables the button while saving', () => {
    const { fixture } = create({ saving: true });
    const button = fixture.nativeElement.querySelector('button[type=submit]') as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.textContent).toContain('Saving');
  });
});
