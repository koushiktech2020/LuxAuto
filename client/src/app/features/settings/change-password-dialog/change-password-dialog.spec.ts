import { TestBed } from '@angular/core/testing';
import {
  ChangePasswordDialog,
  PasswordChange,
} from '@app/features/settings/change-password-dialog/change-password-dialog';

interface Control {
  value: unknown;
  hasError(code: string): boolean;
}
interface DialogInternals {
  form: { controls: Record<string, Control>; patchValue(value: object): void };
  submit(): void;
  weakReason: string;
}

function create(inputs: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(ChangePasswordDialog);
  fixture.componentRef.setInput('open', true);
  for (const [name, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(name, value);
  }
  fixture.detectChanges();
  const saved: PasswordChange[] = [];
  fixture.componentInstance.save.subscribe((change) => saved.push(change));
  return { fixture, dialog: fixture.componentInstance as unknown as DialogInternals, saved };
}

const fill = (dialog: DialogInternals, over: Record<string, string> = {}) =>
  dialog.form.patchValue({
    currentPassword: 'Old-pass-1',
    newPassword: 'New-pass-22',
    confirmPassword: 'New-pass-22',
    ...over,
  });

describe('ChangePasswordDialog', () => {
  it('sends the current and the new password', () => {
    const { dialog, saved } = create();
    fill(dialog);
    dialog.submit();

    expect(saved).toEqual([{ currentPassword: 'Old-pass-1', newPassword: 'New-pass-22' }]);
  });

  it.each([
    ['too short', 'abc12', 'Use at least 8 characters'],
    ['without a number', 'onlyletters', 'Use letters and numbers'],
    ['without a letter', '1234567890', 'Use letters and numbers'],
  ])('refuses a new password that is %s, saying why', (_label, password, reason) => {
    const { dialog, saved } = create();
    fill(dialog, { newPassword: password, confirmPassword: password });
    dialog.submit();

    expect(saved).toEqual([]);
    expect(dialog.weakReason).toBe(reason);
  });

  it('refuses a confirmation that does not match', () => {
    const { dialog, saved } = create();
    fill(dialog, { confirmPassword: 'New-pass-23' });
    dialog.submit();

    expect(saved).toEqual([]);
  });

  it('refuses a new password that is the same as the current one', () => {
    const { dialog, saved } = create();
    fill(dialog, { newPassword: 'Old-pass-1', confirmPassword: 'Old-pass-1' });
    dialog.submit();

    expect(saved).toEqual([]);
  });

  it('marks the current password the server refused, until it is changed', () => {
    const { fixture, dialog } = create();
    fill(dialog);
    fixture.componentRef.setInput('refusedCurrent', 'Old-pass-1');
    fixture.detectChanges();
    expect(dialog.form.controls['currentPassword']?.hasError('refused')).toBe(true);

    dialog.form.patchValue({ currentPassword: 'Other-pass-1' });
    expect(dialog.form.controls['currentPassword']?.hasError('refused')).toBe(false);
  });

  it('disables the button while saving', () => {
    const { fixture } = create({ saving: true });
    const button = fixture.nativeElement.querySelector('button[type=submit]') as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.textContent).toContain('Saving');
  });
});
